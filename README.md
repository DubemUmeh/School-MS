# School Results Management

A single-school academic results platform built with Next.js 15, PostgreSQL and Prisma.

## Scope

- Administrator: academic sessions, terms, classes, subjects, students, teachers and assignments.
- Teachers: assessment configuration, continuous assessment and examination score entry.
- Management: individual student report review, return and approval.
- Parents: admission number and PIN access to published report cards.
- Results: fixed grading scale, class-level competition ranking and versioned reports.

## Architecture

The application is a modular monolith. Business rules belong in server-side services; UI components must not calculate or authorize results. PostgreSQL is the source of truth.

## Environment

Configure:

- `DATABASE_URL`: PostgreSQL connection string.
- `JWT_SECRET`: long random secret used to sign staff and parent portal sessions.

Install dependencies and generate the Prisma client:

```bash
npm install
npx prisma generate
npx prisma db push
npm run dev
```

Create the first ADMIN user with the seed script. Set `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD` in your environment, then run `npm run db:seed`. Do not expose public administrator registration.

## Result lifecycle

Score sheets: DRAFT → SUBMITTED → LOCKED (or RETURNED for correction).

Student reports: DRAFT → READY_FOR_REVIEW → APPROVED → PUBLISHED. A returned report must be corrected and resubmitted. Published reports are the only reports visible in the parent portal.

## Important production work

Before production, implement and test the full CRUD and score-entry actions, transactional report generation, class ranking recalculation, report correction/versioning, PIN reset and rate limiting. Confirm the school's official fixed grading thresholds before using the grading module.
