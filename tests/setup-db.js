process.env.DATABASE_URL ||= process.env.TEST_DATABASE_URL || 'postgres://roledraft:roledraft@localhost:5432/roledraft_test';
process.env.SESSION_SECRET ||= 'test-secret-test-secret-test-secret-123';
process.env.AI_PROVIDER = 'demo';
