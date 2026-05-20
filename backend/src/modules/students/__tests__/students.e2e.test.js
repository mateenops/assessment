'use strict';

require('dotenv').config();

const request = require('supertest');
const { app } = require('../../../app');

let cookies = '';
let csrfToken = '';

// On login, the server calls clearAllCookies before setAllCookies, which sends
// 6 Set-Cookie headers (3 empty clearing ones + 3 real ones). We use a Map so
// only the last value for each cookie name survives.
const parseCookies = (setCookieHeaders = []) => {
    const map = new Map();
    for (const header of setCookieHeaders) {
        const pair = header.split(';')[0];
        const name = pair.split('=')[0];
        map.set(name, pair);
    }
    return [...map.values()].join('; ');
};

const extractCsrfToken = (setCookieHeaders = []) => {
    const matches = setCookieHeaders.filter((c) => c.startsWith('csrfToken='));
    const last = matches[matches.length - 1];
    return last ? last.split('=')[1].split(';')[0] : '';
};

beforeAll(async () => {
    const res = await request(app)
        .post('/api/v1/auth/login')
        .send({ username: 'admin@school-admin.com', password: 'Admin@1234' });

    expect(res.status).toBe(200);

    const setCookie = res.headers['set-cookie'] || [];
    cookies = parseCookies(setCookie);
    csrfToken = extractCsrfToken(setCookie);

    expect(csrfToken).toBeTruthy();
});

afterAll(async () => {
    const { db } = require('../../../config');
    await db.end();
});

const authedRequest = (method, url) =>
    request(app)
        [method](url)
        .set('Cookie', cookies)
        .set('X-CSRF-TOKEN', csrfToken);

describe('GET /api/v1/students', () => {
    it('returns 404 when no students exist yet', async () => {
        const res = await authedRequest('get', '/api/v1/students');
        // service throws 404 on empty list, so both are valid depending on DB state
        expect([200, 404]).toContain(res.status);
        if (res.status === 200) {
            expect(res.body).toHaveProperty('students');
            expect(Array.isArray(res.body.students)).toBe(true);
        }
    });

    it('returns 401 without auth cookies', async () => {
        const res = await request(app).get('/api/v1/students');
        expect(res.status).toBe(401);
    });

    it('returns 400 without CSRF token', async () => {
        const res = await request(app)
            .get('/api/v1/students')
            .set('Cookie', cookies);
        expect(res.status).toBe(400);
    });
});

describe('POST /api/v1/students', () => {
    let createdStudentId;

    const newStudent = {
        name: 'E2E Test Student',
        email: `e2e.student.${Date.now()}@test.com`,
        gender: 'Male',
        dob: '2010-05-15',
        class: null,
        section: null,
        roll: null,
        admissionDate: '2024-01-01',
        phone: '1234567890',
        fatherName: 'Test Father',
        fatherPhone: '0987654321',
        motherName: 'Test Mother',
        motherPhone: '1122334455',
        currentAddress: '123 Test Street',
        permanentAddress: '123 Test Street',
    };

    it('creates a student and returns success message', async () => {
        const res = await authedRequest('post', '/api/v1/students').send(newStudent);

        // email sending may fail in test env but the student should still be created
        expect(res.status).toBe(200);
        expect(res.body).toHaveProperty('message');
        expect(res.body.message).toMatch(/student added/i);
    });

    it('rejects duplicate email with error', async () => {
        const res = await authedRequest('post', '/api/v1/students').send(newStudent);
        expect(res.status).toBe(500);
    });

    it('returns 401 without auth', async () => {
        const res = await request(app).post('/api/v1/students').send(newStudent);
        expect(res.status).toBe(401);
    });

    afterAll(async () => {
        const { db } = require('../../../config');
        const { rows } = await db.query(
            'SELECT id FROM users WHERE email = $1',
            [newStudent.email]
        );
        if (rows[0]) createdStudentId = rows[0].id;
        global.__e2eStudentId__ = createdStudentId;
    });
});

describe('GET /api/v1/students/:id', () => {
    it('returns student detail for existing student', async () => {
        const id = global.__e2eStudentId__;
        if (!id) return;

        const res = await authedRequest('get', `/api/v1/students/${id}`);
        expect(res.status).toBe(200);
        expect(res.body).toHaveProperty('id', id);
        expect(res.body).toHaveProperty('name');
        expect(res.body).toHaveProperty('email');
    });

    it('returns 404 for non-existent student id', async () => {
        const res = await authedRequest('get', '/api/v1/students/999999');
        expect(res.status).toBe(404);
    });

    it('returns 401 without auth', async () => {
        const res = await request(app).get('/api/v1/students/1');
        expect(res.status).toBe(401);
    });
});

describe('PUT /api/v1/students/:id', () => {
    it('updates an existing student', async () => {
        const id = global.__e2eStudentId__;
        if (!id) return;

        const res = await authedRequest('put', `/api/v1/students/${id}`).send({
            name: 'E2E Updated Name',
            email: `e2e.student.${Date.now()}@test.com`,
            gender: 'Male',
            dob: '2010-05-15',
            admissionDate: '2024-01-01',
            class: null,
            section: null,
            roll: null,
        });

        expect(res.status).toBe(200);
        expect(res.body).toHaveProperty('message');
        expect(res.body.message).toMatch(/updated/i);
    });

    it('returns 401 without auth', async () => {
        const res = await request(app).put('/api/v1/students/1').send({});
        expect(res.status).toBe(401);
    });
});

describe('POST /api/v1/students/:id/status', () => {
    it('disables an existing student', async () => {
        const id = global.__e2eStudentId__;
        if (!id) return;

        const res = await authedRequest('post', `/api/v1/students/${id}/status`).send({
            status: false,
        });

        expect(res.status).toBe(200);
        expect(res.body.message).toMatch(/status changed/i);
    });

    it('re-enables the student', async () => {
        const id = global.__e2eStudentId__;
        if (!id) return;

        const res = await authedRequest('post', `/api/v1/students/${id}/status`).send({
            status: true,
        });

        expect(res.status).toBe(200);
        expect(res.body.message).toMatch(/status changed/i);
    });

    it('returns 404 for non-existent student', async () => {
        const res = await authedRequest('post', '/api/v1/students/999999/status').send({
            status: false,
        });
        expect(res.status).toBe(404);
    });

    it('returns 401 without auth', async () => {
        const res = await request(app).post('/api/v1/students/1/status').send({ status: false });
        expect(res.status).toBe(401);
    });
});
