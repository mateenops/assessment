'use strict';

jest.mock('../students-repository');
jest.mock('../../../shared/repository');
jest.mock('../../../utils/send-account-verification-email');

const {
    findAllStudents,
    addOrUpdateStudent,
    findStudentDetail,
    findStudentToSetStatus,
} = require('../students-repository');

const { findUserById } = require('../../../shared/repository');
const { sendAccountVerificationEmail } = require('../../../utils/send-account-verification-email');

const {
    getAllStudents,
    getStudentDetail,
    addNewStudent,
    updateStudent,
    setStudentStatus,
} = require('../students-service');

const { ApiError } = require('../../../utils/api-error');

describe('getAllStudents', () => {
    beforeEach(() => jest.clearAllMocks());

    it('returns students array when records exist', async () => {
        const rows = [{ id: 1, name: 'Alice' }, { id: 2, name: 'Bob' }];
        findAllStudents.mockResolvedValue(rows);

        const result = await getAllStudents({ name: 'Alice' });
        expect(result).toEqual(rows);
        expect(findAllStudents).toHaveBeenCalledWith({ name: 'Alice' });
    });

    it('throws 404 when no students found', async () => {
        findAllStudents.mockResolvedValue([]);

        await expect(getAllStudents({})).rejects.toMatchObject({
            statusCode: 404,
            message: 'Students not found',
        });
    });
});

describe('getStudentDetail', () => {
    beforeEach(() => jest.clearAllMocks());

    it('returns student detail for valid id', async () => {
        const user = { id: 5, email: 'alice@school.com', role_id: 3, is_active: true };
        const detail = { id: 5, name: 'Alice', class: '10A' };
        findUserById.mockResolvedValue(user);
        findStudentDetail.mockResolvedValue(detail);

        const result = await getStudentDetail(5);
        expect(result).toEqual(detail);
    });

    it('throws 404 when user does not exist', async () => {
        findUserById.mockResolvedValue(null);

        await expect(getStudentDetail(999)).rejects.toMatchObject({
            statusCode: 404,
            message: 'Student not found',
        });
        expect(findStudentDetail).not.toHaveBeenCalled();
    });

    it('throws 404 when profile not found after user check', async () => {
        findUserById.mockResolvedValue({ id: 5 });
        findStudentDetail.mockResolvedValue(null);

        await expect(getStudentDetail(5)).rejects.toMatchObject({
            statusCode: 404,
            message: 'Student not found',
        });
    });
});

describe('addNewStudent', () => {
    beforeEach(() => jest.clearAllMocks());

    it('returns success message when student is added and email sent', async () => {
        addOrUpdateStudent.mockResolvedValue({ status: true, userId: 10 });
        sendAccountVerificationEmail.mockResolvedValue();

        const result = await addNewStudent({ email: 'new@school.com' });
        expect(result.message).toMatch(/verification email sent/i);
        expect(sendAccountVerificationEmail).toHaveBeenCalledWith({
            userId: 10,
            userEmail: 'new@school.com',
        });
    });

    it('returns partial success message when email send fails', async () => {
        addOrUpdateStudent.mockResolvedValue({ status: true, userId: 11 });
        sendAccountVerificationEmail.mockRejectedValue(new Error('SMTP error'));

        const result = await addNewStudent({ email: 'new2@school.com' });
        expect(result.message).toMatch(/failed to send verification email/i);
    });

    it('throws ApiError with DB message when stored procedure returns status false', async () => {
        addOrUpdateStudent.mockResolvedValue({ status: false, message: 'Email already exists' });

        await expect(addNewStudent({ email: 'dup@school.com' })).rejects.toMatchObject({
            statusCode: 500,
            message: 'Email already exists',
        });
    });

    it('throws generic ApiError on unexpected error', async () => {
        addOrUpdateStudent.mockRejectedValue(new Error('Connection refused'));

        await expect(addNewStudent({ email: 'x@school.com' })).rejects.toMatchObject({
            statusCode: 500,
            message: 'Unable to add student',
        });
    });
});

describe('updateStudent', () => {
    beforeEach(() => jest.clearAllMocks());

    it('returns success message on update', async () => {
        addOrUpdateStudent.mockResolvedValue({ status: true, message: 'Student updated successfully' });

        const result = await updateStudent({ userId: '5', name: 'Updated Name' });
        expect(result).toEqual({ message: 'Student updated successfully' });
    });

    it('throws ApiError when stored procedure fails', async () => {
        addOrUpdateStudent.mockResolvedValue({ status: false, message: 'Unable to update student' });

        await expect(updateStudent({ userId: '5' })).rejects.toMatchObject({
            statusCode: 500,
            message: 'Unable to update student',
        });
    });
});

describe('setStudentStatus', () => {
    beforeEach(() => jest.clearAllMocks());

    it('returns success message when status is changed', async () => {
        findUserById.mockResolvedValue({ id: 3 });
        findStudentToSetStatus.mockResolvedValue(1);

        const result = await setStudentStatus({ userId: 3, reviewerId: 1, status: false });
        expect(result).toEqual({ message: 'Student status changed successfully' });
        expect(findStudentToSetStatus).toHaveBeenCalledWith({ userId: 3, reviewerId: 1, status: false });
    });

    it('throws 404 when student does not exist', async () => {
        findUserById.mockResolvedValue(null);

        await expect(setStudentStatus({ userId: 999, reviewerId: 1, status: false })).rejects.toMatchObject({
            statusCode: 404,
            message: 'Student not found',
        });
        expect(findStudentToSetStatus).not.toHaveBeenCalled();
    });

    it('throws 500 when DB update affects no rows', async () => {
        findUserById.mockResolvedValue({ id: 3 });
        findStudentToSetStatus.mockResolvedValue(0);

        await expect(setStudentStatus({ userId: 3, reviewerId: 1, status: false })).rejects.toMatchObject({
            statusCode: 500,
            message: 'Unable to disable student',
        });
    });
});
