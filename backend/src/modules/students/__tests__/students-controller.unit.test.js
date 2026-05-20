'use strict';

jest.mock('../students-service');

const {
    getAllStudents,
    getStudentDetail,
    addNewStudent,
    updateStudent,
    setStudentStatus,
} = require('../students-service');

const {
    handleGetAllStudents,
    handleGetStudentDetail,
    handleAddStudent,
    handleUpdateStudent,
    handleStudentStatus,
} = require('../students-controller');

const mockReqRes = ({ query = {}, params = {}, body = {}, user = { id: 1, roleId: 1 } } = {}) => {
    const req = { query, params, body, user };
    const res = {
        json: jest.fn(),
        status: jest.fn().mockReturnThis(),
    };
    const next = jest.fn();
    return { req, res, next };
};

// express-async-handler passes errors to next() instead of throwing
const callHandler = async (handler, reqRes) => {
    await handler(reqRes.req, reqRes.res, reqRes.next);
};

describe('handleGetAllStudents', () => {
    beforeEach(() => jest.clearAllMocks());

    it('passes query params to getAllStudents and returns { students }', async () => {
        const students = [{ id: 1, name: 'Alice' }];
        getAllStudents.mockResolvedValue(students);

        const { req, res, next } = mockReqRes({
            query: { name: 'Alice', className: '10A', section: 'A', roll: '5' },
        });

        await callHandler(handleGetAllStudents, { req, res, next });

        expect(getAllStudents).toHaveBeenCalledWith({
            name: 'Alice',
            className: '10A',
            section: 'A',
            roll: '5',
        });
        expect(res.json).toHaveBeenCalledWith({ students });
    });

    it('passes undefined filters when query is empty', async () => {
        getAllStudents.mockResolvedValue([{ id: 2 }]);

        const { req, res, next } = mockReqRes();
        await callHandler(handleGetAllStudents, { req, res, next });

        expect(getAllStudents).toHaveBeenCalledWith({
            name: undefined,
            className: undefined,
            section: undefined,
            roll: undefined,
        });
    });

    it('propagates service errors via next()', async () => {
        const error = new Error('DB down');
        getAllStudents.mockRejectedValue(error);

        const { req, res, next } = mockReqRes();
        await callHandler(handleGetAllStudents, { req, res, next });
        expect(next).toHaveBeenCalledWith(error);
    });
});

describe('handleGetStudentDetail', () => {
    beforeEach(() => jest.clearAllMocks());

    it('extracts :id from params and returns student', async () => {
        const student = { id: 42, name: 'Bob' };
        getStudentDetail.mockResolvedValue(student);

        const { req, res, next } = mockReqRes({ params: { id: '42' } });
        await callHandler(handleGetStudentDetail, { req, res, next });

        expect(getStudentDetail).toHaveBeenCalledWith('42');
        expect(res.json).toHaveBeenCalledWith(student);
    });

    it('propagates 404 from service via next()', async () => {
        const { ApiError } = require('../../../utils/api-error');
        const error = new ApiError(404, 'Student not found');
        getStudentDetail.mockRejectedValue(error);

        const { req, res, next } = mockReqRes({ params: { id: '999' } });
        await callHandler(handleGetStudentDetail, { req, res, next });
        expect(next).toHaveBeenCalledWith(error);
    });
});

describe('handleAddStudent', () => {
    beforeEach(() => jest.clearAllMocks());

    it('passes full body to addNewStudent and returns message', async () => {
        const payload = { name: 'Carol', email: 'carol@school.com', gender: 'Female' };
        const response = { message: 'Student added and verification email sent successfully.' };
        addNewStudent.mockResolvedValue(response);

        const { req, res, next } = mockReqRes({ body: payload });
        await callHandler(handleAddStudent, { req, res, next });

        expect(addNewStudent).toHaveBeenCalledWith(payload);
        expect(res.json).toHaveBeenCalledWith(response);
    });

    it('propagates duplicate email error via next()', async () => {
        const { ApiError } = require('../../../utils/api-error');
        const error = new ApiError(500, 'Email already exists');
        addNewStudent.mockRejectedValue(error);

        const { req, res, next } = mockReqRes({ body: { email: 'dup@school.com' } });
        await callHandler(handleAddStudent, { req, res, next });
        expect(next).toHaveBeenCalledWith(error);
    });
});

describe('handleUpdateStudent', () => {
    beforeEach(() => jest.clearAllMocks());

    it('merges :id as userId into body payload', async () => {
        const response = { message: 'Student updated successfully' };
        updateStudent.mockResolvedValue(response);

        const { req, res, next } = mockReqRes({
            params: { id: '7' },
            body: { name: 'Dave', email: 'dave@school.com' },
        });
        await callHandler(handleUpdateStudent, { req, res, next });

        expect(updateStudent).toHaveBeenCalledWith({
            name: 'Dave',
            email: 'dave@school.com',
            userId: '7',
        });
        expect(res.json).toHaveBeenCalledWith(response);
    });

    it('propagates service errors via next()', async () => {
        const error = new Error('Update failed');
        updateStudent.mockRejectedValue(error);

        const { req, res, next } = mockReqRes({ params: { id: '7' }, body: {} });
        await callHandler(handleUpdateStudent, { req, res, next });
        expect(next).toHaveBeenCalledWith(error);
    });
});

describe('handleStudentStatus', () => {
    beforeEach(() => jest.clearAllMocks());

    it('extracts userId from params, reviewerId from req.user, status from body', async () => {
        const response = { message: 'Student status changed successfully' };
        setStudentStatus.mockResolvedValue(response);

        const { req, res, next } = mockReqRes({
            params: { id: '10' },
            user: { id: 1, roleId: 1 },
            body: { status: false },
        });
        await callHandler(handleStudentStatus, { req, res, next });

        expect(setStudentStatus).toHaveBeenCalledWith({
            userId: '10',
            reviewerId: 1,
            status: false,
        });
        expect(res.json).toHaveBeenCalledWith(response);
    });

    it('propagates 404 when student does not exist via next()', async () => {
        const { ApiError } = require('../../../utils/api-error');
        const error = new ApiError(404, 'Student not found');
        setStudentStatus.mockRejectedValue(error);

        const { req, res, next } = mockReqRes({ params: { id: '999' }, body: { status: false } });
        await callHandler(handleStudentStatus, { req, res, next });
        expect(next).toHaveBeenCalledWith(error);
    });
});
