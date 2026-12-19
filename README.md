# Chaloo — Car Journey Booking System: The Complete Engineering & Source-Code Reference Book

> **Repository:** [`Mayur-007S/Chalooo---Car-Journey-Booking`](https://github.com/Mayur-007S/Chalooo---Car-Journey-Booking)  
> **Artifact:** `com.api:Chaloo:0.0.1-SNAPSHOT`  
> **Stack:** Java 21 · Spring Boot 3.5.6 · Spring Security 6 · JJWT 0.12.5 · Spring Data JPA · MySQL 8+ · Thymeleaf · Spring Cache · Maven Wrapper 3.3.4

---

## Book Cover & Preface

**Chaloo** is a backend REST API platform for **peer-to-peer car journey booking and ride-sharing** (inspired by BlaBlaCar / intercity carpooling). Drivers register vehicles (`Car`), publish scheduled journeys (`Trip`) with origin, destination, timestamps, and seat counts, and passengers search trips, reserve seats (`Booking`), pay (`Payment`), rate one another (`Review`), and receive automated HTML lifecycle emails—while an HTTP auditing filter (`UniqueIdFilter`) records request/response traces to MySQL (`APILogs`) and an admin dashboard renders Maven Surefire test reports over Thymeleaf.

This book is written as a **self-contained, "zero-prior-memory" engineering manual**. Every single file in the repository—from Maven build scripts, environment properties, Logback configuration, Spring Security filters, JPA entities, DTO records, mappers, repositories, custom exceptions, business services, REST controllers, OpenAPI specs, Thymeleaf HTML templates, and JUnit/Mockito test suites—is documented here with:

1. **Context First ("Why This Exists")** — The architectural role of each file and why specific patterns or libraries are used.
2. **Exact Code & Config Blocks** — Complete, line-numbered listings matching the repository source.
3. **Line-by-Line Breakdown** — Plain-language explanation of every import, annotation, property, SQL query, and method.
4. **Runtime Flow & "Future-Me" Gotchas** — Execution traces plus every real bug, version quirk, cache collision, security trap, and configuration pitfall verified directly from the codebase.

---

## High-Level System Architecture

```
                         ┌──────────────────────────────────────────────┐
                         │           HTTP Client / Postman / UI         │
                         │      (CORS allowed: http://localhost:3000)   │
                         └──────────────────────┬───────────────────────┘
                                                │ HTTP :8085
                                                ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ Servlet & Spring Security Filter Chain                                                 │
│  1. UniqueIdFilter (OncePerRequestFilter)                                              │
│     • Injects transactionId & correlationId into SLF4J MDC                             │
│     • Wraps request (100-byte cache) & response, logs & persists APILogs to MySQL      │
│  2. Spring Security FilterChain (STATELESS)                                            │
│     • Permits: /api/v1/user/{register,login,forgot-password,reset-password}            │
│     • Role-gates: /api/v1/admin/** -> ROLE_ADMIN                                       │
│     • JwtFilter (before UsernamePasswordAuthenticationFilter): parses Bearer JWT,      │
│       loads UserDetails via MyUserDetailsService, sets SecurityContextHolder           │
└───────────────────────────────────────────────┬────────────────────────────────────────┘
                                                │
                                                ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ REST Controllers (/api/v1/*) + @PreAuthorize Method Security + GlobalExceptionHandler  │
│  UserController · PasswordResetController · CarController · TripController             │
│  BookingController · PaymentController · ReviewController · CacheController            │
│  AdminController (REST + Thymeleaf ModelAndView /email-test-dashboard)                 │
└───────────────────────────────────────────────┬────────────────────────────────────────┘
                                                │
          ┌─────────────────────────────────────┼─────────────────────────────────────┐
          ▼                                     ▼                                     ▼
┌───────────────────┐               ┌───────────────────────┐             ┌──────────────────────┐
│ Business Services │               │ Spring Cache (@Enable)│             │ Async Mail & Cron    │
│ & Auth Services   │◄─────────────►│ ConcurrentMapCache    │             │ ThreadPool ("email-")│
│ ObjectValidator   │               │ users, cars, trips,   │             │ EmailScheduling      │
│ DTO <-> Mappers   │               │ bookings, payments,   │             │ MailServiceImpl +    │
└─────────┬─────────┘               │ reviews               │             │ Thymeleaf Templates  │
          │                         └───────────────────────┘             └──────────┬───────────┘
          ▼                                                                          ▼
┌───────────────────────────────────────┐                               ┌────────────────────────┐
│ Spring Data JPA Repositories          │                               │ Gmail SMTP (TLS :587)  │
│ MySQL 8+ (chaloo_db / ${DATABASE_URL})│                               │ (Artemis JMS commented)│
└───────────────────────────────────────┘                               └────────────────────────┘
```

---

## Complete Book Table of Contents

| Chapter | File | Scope & Repository Files Covered |
| :--- | :--- | :--- |
| **Chapter 1** | [`docs/01-environment-and-build-system.md`](docs/01-environment-and-build-system.md) | **Environment, Tools & Maven Build System** — JDK 21, MySQL, SMTP, `.gitignore`, `.gitattributes`, `.mvn/wrapper/maven-wrapper.properties`, `mvnw`, `mvnw.cmd`, and line-by-line `pom.xml` dependency & plugin breakdown. |
| **Chapter 2** | [`docs/02-configuration-and-logging.md`](docs/02-configuration-and-logging.md) | **Bootstrapping, Profiles, Secrets & Logging** — `ChalooApplication.java` (`Dotenv` loader), `application.properties`, `application-dev.properties`, `application-prod.properties`, and `logback.xml`. |
| **Chapter 3** | [`docs/03-architecture-and-infrastructure.md`](docs/03-architecture-and-infrastructure.md) | **Cross-Cutting Infrastructure** — `AppConfig.java`, `AsyncConfig.java`, `SecurityConfig.java`, `JwtFilter.java`, `UniqueIdFilter.java`, `CacheInspector.java`, and `ObjectValidator.java`. |
| **Chapter 4** | [`docs/04-domain-models-and-entities.md`](docs/04-domain-models-and-entities.md) | **JPA Domain Models & Entities** — `User.java`, `UserPrinciple.java`, `Car.java`, `Trip.java`, `Booking.java`, `Payment.java`, `Review.java`, `PasswordResetToken.java`, `APILogs.java`, and `EmailRequest.java`. |
| **Chapter 5** | [`docs/05-dtos-and-mappers.md`](docs/05-dtos-and-mappers.md) | **DTO Records, Request Models & Mappers** — `LoginUserDTO.java`, `UserDTO.java`, `ForgotPasswordRequest.java`, `ResetPasswordRequest.java`, `CarDTO.java`, `TripDTO.java`, `BookDTO.java`, `PaymentDTO.java`, `ReviewDTO.java`, `UserMapper.java`, `CarMapper.java`, `TripMapper.java`, `BookingMapper.java`, and `PaymentMapper.java`. |
| **Chapter 6** | [`docs/06-repositories-and-data-access.md`](docs/06-repositories-and-data-access.md) | **Repositories & Data Access Layer** — `UserRepository.java`, `PasswordResetTokenRepository.java`, `CarRepository.java`, `TripRepository.java`, `BookingRepository.java`, `PaymentRepository.java`, `ReviewRepository.java`, and `APILogsRepository.java`. |
| **Chapter 7** | [`docs/07-exceptions-and-error-handling.md`](docs/07-exceptions-and-error-handling.md) | **Exceptions & Global Error Handling** — `ErrorResponse.java`, `NotFoundException.java`, `ObjectNotValidateException.java`, `BookingCreationException.java`, `BookingCanceletionException.java`, `MailExceptions.java`, and `GlobalExceptionHandler.java`. |
| **Chapter 8** | [`docs/08-authentication-and-business-services.md`](docs/08-authentication-and-business-services.md) | **Authentication & Business Service Layer** — `JwtService.java`, `MyUserDetailsService.java`, `UserService.java`/`UserServiceImpl.java`, `PasswordResetService.java`/`PasswordResetServiceImpl.java`, `CarService.java`/`CarServiceImpl.java`, `TripService.java`/`TripServiceImpl.java`, `BookingService.java`/`BookingServiceImpl.java`, `PaymentService.java`/`PaymentServiceImpl.java`, `ReviewService.java`/`ReviewServiceImpl.java`, and `APILogsService.java`/`APILogsServiceImpl.java`. |
| **Chapter 9** | [`docs/09-controllers-and-api-contracts.md`](docs/09-controllers-and-api-contracts.md) | **REST Controllers, Dashboard & OpenAPI Specs** — `UserController.java`, `PasswordResetController.java`, `CarController.java`, `TripController.java`, `BookingController.java`, `PaymentController.java`, `ReviewController.java`, `CacheController.java`, `AdminController.java`, `chalooAPIs.yml`, and `chalooAPIs.json`. |
| **Chapter 10** | [`docs/10-email-scheduling-messaging-and-templates.md`](docs/10-email-scheduling-messaging-and-templates.md) | **Async Email, Cron Scheduling, JMS Stubs & Thymeleaf Templates** — `MailService.java`, `MailServiceImpl.java`, `EmailScheduling.java`, `EmailMessageProducer.java`, `EmailMessageConsumer.java`, `EmailImages/email.png`, and all 10 HTML templates under `src/main/resources/templates/`. |
| **Chapter 11** | [`docs/11-testing-strategy-and-test-suites.md`](docs/11-testing-strategy-and-test-suites.md) | **Testing Strategy & Test Suites** — `ChalooApplicationTests.java`, `MyUserDetailsServiceTest.java`, `BookingServiceImplTest.java`, `TripServiceImplTest.java`, `EmailNotificationE2ETest.java`, and `EmailNotificationIntegrationTest.java`. |
| **Chapter 12** | [`docs/12-build-deployment-and-existing-docs-audit.md`](docs/12-build-deployment-and-existing-docs-audit.md) | **Build, Deployment, Existing Docs Audit & "Future-Me" Gotcha Registry** — Production JAR packaging, runtime environment setup, audit of pre-existing markdown files (`README.md`, `FORGOT_PASSWORD_FEATURE.md`, `JWT_WORKFLOW.md`, `EMAIL_TESTING_REPORT.md`, `INTERVIEW_QA.md`), and the master bug/gotcha index. |

---

## Quick-Start Summary (Extracted from Actual Source)

1. **Required Software:** JDK 21, MySQL 8.x (`chaloo_db` schema), Gmail SMTP App Password (optional if not testing email), Internet/Maven Central for initial `./mvnw` dependency resolution.
2. **Required `.env` Variables (loaded at startup by `ChalooApplication.main` via `dotenv-java`):**
   - `DATABASE_URL` (e.g., `jdbc:mysql://localhost:3306/chaloo_db`)
   - `DB_USERNAME`
   - `DB_PASSWORD`
   - `JWT_SECRET` (Note: `application-prod.properties` binds `jwt.secret=${JWT_SECRET}`, though `JwtService` currently ignores it and generates an ephemeral key on startup—see Chapter 8!)
   - `EMAIL_USERNAME`
   - `EMAIL_PASSWORD`
3. **Run Command:**
   - Linux/macOS: `./mvnw spring-boot:run`
   - Windows: `mvnw.cmd spring-boot:run`
4. **Listening Port:** `8085` (configured in `src/main/resources/application.properties`, overriding Spring Boot's default `8080`).
5. **Role Naming Convention:** Register users with `ROLE_PASSENGER`, `ROLE_DRIVER`, or `ROLE_ADMIN` so `@PreAuthorize("hasAnyRole(...)")` matches `UserPrinciple.getAuthorities()`.
