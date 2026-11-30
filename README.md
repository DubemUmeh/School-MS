# School Results Management

A single-school student results management system built with Next.js 15, TypeScript, Prisma 6 and PostgreSQL.

## Roles and responsibilities

- **Administrator:** configure academic sessions and terms, resumption dates, classes, subjects, students, teacher accounts, enrolments, school branding and subject-teacher assignments.
- **Teacher:** enter each student's first test, second test and examination scores; save drafts; submit assigned subject sheets; add class-teacher comments; correct marks for returned reports.
- **Management:** review each student's report independently, return it with a reason or approve it, add headteacher comments, and publish approved reports.
- **Parent/student:** sign in using admission number and secret PIN and view published report cards.

## Fixed assessment and grading policy

Each subject has three fixed components:

| Component | Maximum |
| --- | ---: |
| 1st Test | 20 |
| 2nd Test | 20 |
| Examination | 60 |
| **Total** | **100** |

| Score | Grade | Remark |
| --- | --- | --- |
| 80–100 | A | Excellent |
| 60–79 | B | Very Good |
| 50–59 | C | Good |
| 40–49 | D | Pass |
| Below 40 | F | Fail |

The system calculates subject totals, overall average and competition rank within the student's class for the selected term. Equal averages receive the same position and the next position is skipped.

## Report card

The parent portal report is a formal, single-table report with subject, first test, second test, examination, total, grade and remark columns. It includes student identity, session, term, class, configured term resumption date, total marks, average, class position, class-teacher and headteacher comments, school name/logo and signature spaces.

The report is responsive on screen. Use **Print / Save as PDF** in the parent portal to print or save it as an A4 landscape PDF from the browser. This branch does not currently generate and store PDF files on the server.

Only reports in the `PUBLISHED` state are visible in the parent portal.

## Local setup

Use Node.js 20 or later.

1. Copy `.env.example` to `.env` and set `DATABASE_URL`, `JWT_SECRET`, `ADMIN_NAME`, `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
2. Install dependencies and generate the Prisma client (the committed lockfile needs regeneration before using `npm ci`):

```bash
npm install
npx prisma generate
```

3. For a **new, empty development database only**, create the schema:

```bash
npx prisma db push
```

4. Create the first administrator:

```bash
npm run db:seed
```

5. Start the app:

```bash
npm run dev
```

## Important database warning

This branch replaces the previous multi-school schema and is **not backwards-compatible** with an existing database from the old application. Do not run `prisma db push` against an existing or production database. Back up and export the old data, map it to the single-school schema, test the migration on a separate database, and only then plan the production cutover. A production deployment should use reviewed Prisma migrations (`prisma migrate deploy`) rather than an unreviewed schema push.

## Security and operational notes

- Staff passwords and parent PINs are stored as bcrypt hashes. The initial/reset six-digit parent PIN is displayed once to the administrator and must be delivered to the parent through a secure channel.
- Staff and parent portal sessions are signed JWTs in HTTP-only cookies.
- Login attempts are rate-limited in the current application process. This in-memory limiter is a basic single-instance safeguard; deploy a shared Redis-backed limiter before running multiple serverless or application instances.
- Administrative changes, score submissions, report generation, report decisions and publication are written to the audit log.
- A returned report can only have its marks changed for the affected student(s). After corrections, an administrator regenerates the complete class report pack; prior versions are marked `SUPERSEDED` and the refreshed class set returns to management review so class positions remain consistent.

## Verification

The repository includes type-check, lint and build scripts. The CI workflow runs Prisma validation/client generation, TypeScript checking, linting and the Next.js production build on pushes and pull requests.
