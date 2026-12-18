import dotenv from 'dotenv';
import path from 'path';

// Load project root .env first, then backend/.env as fallback (without overriding existing keys)
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
