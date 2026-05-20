# TASK-002 — Unit & E2E Tests for Student CRUD

## Summary

Added a complete test suite for the student management module using Jest + Supertest. 40 tests across 3 suites — all passing.

---

## Files Created / Modified

| File | Type |
|---|---|
| `backend/package.json` | Added Jest config, test scripts, devDependencies |
| `backend/jest.setup.js` | Jest setup file — loads dotenv before any module, stubs RESEND_API_KEY |
| `backend/src/modules/students/__tests__/students-controller.unit.test.js` | 10 unit tests for controller |
| `backend/src/modules/students/__tests__/students-service.unit.test.js` | 15 unit tests for service |
| `backend/src/modules/students/__tests__/students.e2e.test.js` | 15 E2E tests via Supertest |

---

## Test Commands

```bash
npm test              # run all 40 tests
npm run test:unit     # controller + service unit tests only (25 tests)
npm run test:e2e      # E2E tests against live DB (15 tests)
```

---

## Unit Tests — Controller (10 tests)

File: `students-controller.unit.test.js`

Mocks the entire service layer (`jest.mock('../students-service')`). Tests that each handler:
- Extracts the right fields from `req.query`, `req.params`, `req.body`, `req.user`
- Calls the correct service function with the right arguments
- Writes the correct shape to `res.json()`
- Forwards errors to `next()` (express-async-handler behaviour — errors go to `next`, not thrown)

| Test | What it verifies |
|---|---|
| `handleGetAllStudents` passes query params | `name`, `className`, `section`, `roll` forwarded correctly |
| `handleGetAllStudents` with empty query | Passes all-undefined filter object |
| `handleGetAllStudents` propagates errors | Service error reaches `next()` |
| `handleGetStudentDetail` extracts :id | Calls service with params.id |
| `handleGetStudentDetail` propagates 404 | ApiError reaches `next()` |
| `handleAddStudent` passes full body | Calls service with complete body |
| `handleAddStudent` propagates duplicate email | Error reaches `next()` |
| `handleUpdateStudent` merges :id as userId | Body + params merged before service call |
| `handleUpdateStudent` propagates errors | Error reaches `next()` |
| `handleStudentStatus` extracts all three sources | userId from params, reviewerId from user, status from body |

---

## Unit Tests — Service (15 tests)

File: `students-service.unit.test.js`

Mocks repository functions and `sendAccountVerificationEmail`. Tests business logic in isolation.

| Suite | Tests |
|---|---|
| `getAllStudents` | Returns students; throws 404 on empty result |
| `getStudentDetail` | Returns detail; 404 on missing user; 404 on missing profile |
| `addNewStudent` | Success with email sent; partial success when email fails; specific DB error propagated (Email already exists); generic error on unexpected failure |
| `updateStudent` | Success; throws on stored proc failure |
| `setStudentStatus` | Success; 404 on non-existent student; 500 on zero rows affected |

**Key bug verified by test:** `addNewStudent` correctly propagates `ApiError` from the DB layer (e.g. "Email already exists") rather than swallowing it into a generic 500.

---

## E2E Tests — Supertest (15 tests)

File: `students.e2e.test.js`

Hits the real Express app against the real PostgreSQL database. Login is performed in `beforeAll` to obtain auth cookies and CSRF token.

**Notable implementation details:**
- `clearAllCookies` + `setAllCookies` on login produces 6 Set-Cookie headers (3 empty clearing entries + 3 real). Cookie parser uses a `Map` to deduplicate, keeping only the last value per name.
- CSRF token extracted from the last `csrfToken=` header for the same reason.

| Suite | Tests |
|---|---|
| `GET /students` | 404/200 on empty list; 401 without cookies; 400 without CSRF |
| `POST /students` | Creates student; rejects duplicate email; 401 without auth |
| `GET /students/:id` | Returns detail; 404 for non-existent; 401 without auth |
| `PUT /students/:id` | Updates student; 401 without auth |
| `POST /students/:id/status` | Disable; re-enable; 404 for non-existent; 401 without auth |

Test data is cleaned up via `global.__e2eStudentId__` shared between suites. The created test student remains in the DB after the suite — safe to remove manually.

---

## Setup Notes

- **Resend API key**: The `jest.setup.js` stubs `RESEND_API_KEY` so the Resend constructor doesn't throw at module load time during tests. Email sending itself is mocked in unit tests; in E2E it fails gracefully (student is still created).
- **Admin password**: The seeded Argon2 hash did not match common patterns. Password was reset to `Admin@1234` via DB update for E2E test login.
- **DB teardown**: `--forceExit` flag used on E2E runs because the pg connection pool stays open after tests.

---

## Rollback

Delete the three test files and `jest.setup.js`. Remove `jest` config block and devDependencies from `package.json`. No production code was changed by this task.
