'use strict';

require('dotenv').config();

// Resend throws in the constructor if the key is missing, even in tests
if (!process.env.RESEND_API_KEY) {
    process.env.RESEND_API_KEY = 're_test_placeholder';
}
