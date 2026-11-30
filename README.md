# Sweety - Blood Glucose Tracker

A full-stack blood glucose tracking application.

## Features
- User signup and login
- JWT authentication
- Bcrypt password hashing
- Add, edit and delete glucose readings
- Four daily reading slots
- Input validation: 40-600 mg/dL
- One reading per slot per day
- Maximum four readings per day
- Prevent future dates
- Daily, MTD and Monthly reports
- Highest, lowest, average and total readings
- Glucose dashboard and charts

## Tech Stack
- React and Vite
- Node.js and Express
- PostgreSQL
- JWT and bcryptjs
- Recharts and Lucide React

## Demo Account
Email: demo@sweety.app
Password: SweetyDemo@123

## Local Setup

1. Clone the repository.
2. Run `npm install` in the root folder.
3. Run `npm install` inside the server folder.
4. Create `server/.env` using `server/.env.example`.
5. Create PostgreSQL database `sweety_db`.
6. Run the schema SQL file.
7. Start backend using `npm run dev` inside server.
8. Start frontend using `npm run dev` in root.

## API Endpoints
- POST /api/auth/signup
- POST /api/auth/login
- GET /api/readings
- POST /api/readings
- PUT /api/readings/:id
- DELETE /api/readings/:id
- GET /api/reports
- GET /api/health

## Author
Prakash C
