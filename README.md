# Campus OPD

A token-based OPD queue and clinic system for Government Engineering College, Khagaria. Students take a token for a department from their phone, see their position and expected wait, and get a prescription at the end of the visit. Doctors run the queue from a dashboard. There is also an emergency button that does not need an account.

Built with Spring Boot 4, Java 21, Maven and MySQL 8. The frontend is plain HTML, CSS and JavaScript served by the same Spring Boot app, so there is no separate frontend build.

## What it does

Students
- Sign up and log in with an email OTP, or with Google
- Take a token for a department and see live waiting counts, position and estimated wait
- Cancel a token, view visit history and prescriptions
- Describe symptoms to a small helper that suggests a department (uses the Anthropic API if a key is set, otherwise a keyword matcher)
- Download or delete their own data

Doctors and staff
- Live queue with a department filter, call next, skip, complete
- Write prescriptions, with the patient's earlier visits visible during the consultation
- Daily numbers, hourly load, 7-day trend and a CSV report
- Activity log of staff actions, and optional authenticator-app 2-step verification

Emergency page
- Works without logging in. Hold the SOS button, pick what happened, where, and a phone number
- Staff see it at the top of their dashboard with an alarm and move it through raised, seen, on the way, arrived and resolved
- The person who raised it gets a private tracking page

Also: a waiting-room TV screen at `/display.html`, English/Hindi switch, and an installable PWA with an offline page.

## Running it locally

1. Install MySQL 8 and create the database and user:

```sql
CREATE DATABASE campus_opd CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER 'opd'@'%' IDENTIFIED BY 'choose-a-password';
GRANT ALL PRIVILEGES ON campus_opd.* TO 'opd'@'%';
```

2. Open the project folder in IntelliJ as a Maven project.
3. In the run configuration for `CampusOpdApplication`, set these environment variables:

```
DB_USER=opd
DB_PASSWORD=choose-a-password
JWT_SECRET=<at least 32 random characters>
STAFF_CODE=<code that staff must enter to create an account>
```

4. Run `CampusOpdApplication` and open http://localhost:8080

The tables are created on first start. Logs are written to `logs/opd.log`.

For local testing you can set the active profile to `dev`. It prints the OTP on the login screen so you do not need a mail server. Do not use it on a real server.

## Configuration

Everything is read from environment variables. The full list with defaults is in `src/main/resources/application.properties`. The ones you will usually touch:

| Variable | Purpose |
|---|---|
| `DB_USER`, `DB_PASSWORD`, `DB_URL` | MySQL login. `DB_PASSWORD` is required |
| `JWT_SECRET` | Signs login tokens. Must be 32+ characters. If empty, a random key is generated on every start |
| `STAFF_CODE` | Needed to create a staff account. If empty, staff sign-up is off |
| `SPRING_MAIL_HOST`, `SPRING_MAIL_PORT`, `SPRING_MAIL_USERNAME`, `SPRING_MAIL_PASSWORD` | SMTP server used to send OTP emails (for Gmail, use an app password) |
| `GOOGLE_CLIENT_ID` | Turns on Sign in with Google |
| `ANTHROPIC_API_KEY` | Turns on the AI department helper |
| `COLLEGE_PHONE`, `COLLEGE_EMAIL` | Contact details shown in the footer |
| `OPD_ENFORCE_HOURS`, `OPD_OPEN_TIME`, `OPD_CLOSE_TIME`, `OPD_OPEN_DAYS` | OPD timings (IST) |

Do not commit real values. Copy `.env.example` to `.env` for Docker and keep `.env` out of git (it is already in `.gitignore`).

## Docker

```
cp .env.example .env
docker compose up -d --build
```

This starts the app, MySQL and a Caddy proxy that handles HTTPS. Only ports 80 and 443 are exposed. `deploy/backup.sh` takes a database backup.

## Tests

```
./mvnw test
```

The token queue, JWT and rate limit tests do not need a database. The startup test runs only when `DB_PASSWORD` is set.

## How token numbers stay unique

Two students can press the button at the same moment, so this is handled in two places:

- Token creation in `TokenService` runs inside a `synchronized` block.
- The `tokens` table has a unique constraint on department, date and sequence number, and another that allows one active token per patient. If a save clashes, the service tries again with the next number.

## Project layout

```
src/main/java/com/ankit/campusopd
    config/       security filters, JWT, rate limiting, startup checks
    controller/   REST endpoints
    service/      token queue, OTP, emergency, triage, audit log, 2FA
    model/        JPA entities
    repository/   database queries
    dto/          request and response objects
    exception/    common error handling
    security/     TOTP and encryption helpers
src/main/resources/static    HTML, CSS and JS pages
src/test/java                unit tests
deploy/                      Caddy config and backup script
```

## Notes

- Run a single instance of the app. Rate limits, login lockout and caches are kept in memory.
- This is a college project, not a certified medical system.
