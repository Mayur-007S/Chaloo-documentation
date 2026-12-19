# Chapter 12: Build, Deployment, Existing Docs Audit & "Future-Me" Gotcha Registry

This final chapter walks through packaging and deploying **Chaloo**, audits the five pre-existing markdown files in the repository root against the actual Java source code, and consolidates every verified bug, mismatch, and edge case into a single prioritized reference index.

---

## 12.1 Build, Packaging & Deployment Flow

### 1. Local / CI Build Steps
```bash
# 1. Run unit tests (note: @SpringBootTest classes require DB + env vars unless skipped/excluded)
./mvnw test

# 2. Package executable Spring Boot fat JAR (output: target/Chaloo-0.0.1-SNAPSHOT.jar)
./mvnw clean package

# 3. Package without running tests (useful when MySQL is not running on build host)
./mvnw clean package -DskipTests
```
What `spring-boot-maven-plugin` produces:
- Compiles Java 21 bytecode with Lombok annotation processing (`maven-compiler-plugin`).
- Repackages compiled classes (`BOOT-INF/classes`) and runtime dependencies (`BOOT-INF/lib`, excluding `lombok`) into `target/Chaloo-0.0.1-SNAPSHOT.jar` with `Main-Class: org.springframework.boot.loader.launch.JarLauncher` and `Start-Class: com.api.ChalooApplication`.

### 2. Target Server Prerequisites
- **OS**: Linux (Ubuntu/Debian/Amazon Linux) or Windows Server with **JDK 21** (`java -version`).
- **Database**: **MySQL 8.x** running locally or remotely with a schema explicitly named **`chaloo_db`**:
  ```sql
  CREATE DATABASE IF NOT EXISTS chaloo_db;
  ```
  *(Schema name `chaloo_db` is hardcoded in `TripRepository` lines 38 & 65 and `PaymentRepository` line 15!)*
- **Outbound Network**: TCP port **587** outbound to `smtp.gmail.com` for STARTTLS email delivery (if using Gmail SMTP).
- **Inbound Port**: TCP port **8085** (`server.port=8085` in `application.properties`), typically fronted by Nginx/Caddy terminating TLS/HTTPS on port `443` and proxying to `http://127.0.0.1:8085`.

### 3. Runtime Environment Configuration
Create `.env` in the working directory **or** export OS environment variables before launching `java -jar`:
```env
DATABASE_URL=jdbc:mysql://localhost:3306/chaloo_db
DB_USERNAME=root
DB_PASSWORD=your_mysql_password
JWT_SECRET=your_secret_placeholder
EMAIL_USERNAME=your_gmail@gmail.com
EMAIL_PASSWORD=your_16_char_gmail_app_password
```
Launch command:
```bash
java -jar target/Chaloo-0.0.1-SNAPSHOT.jar
# Or override active profile to dev:
java -jar target/Chaloo-0.0.1-SNAPSHOT.jar --spring.profiles.active=dev
```

---

## 12.2 Audit of Pre-Existing Repository Markdown Docs

The repository root contains five pre-existing markdown documents. Several contain aspirational or outdated details that diverge from the actual Java implementation:

| File | Purpose in Repo | Verified Discrepancies vs Actual Source Code |
| :--- | :--- | :--- |
| `README.md` (403 lines) | General developer overview & setup guide. | • Claims port `8080` and context path `/api`, whereas `application.properties` sets `server.port=8085` with no context path.<br>• Lists endpoints like `/api/users/profile`, `/api/trips/search?from=...`, `/api/bookings/book` (actual paths are `/api/v1/user/...`, `/api/v1/trip/...`, `/api/v1/bookings/add`).<br>• Claims `GlobalExceptionHandler` catches `MethodArgumentNotValidException`, `ResourceNotFoundException`, `BadCredentialsException`, and `Exception` (none of those handlers exist in `GlobalExceptionHandler.java`).<br>• Claims `@CacheEvict` is used on `updateTrip()` (`updateTrip` actually uses `@CachePut`) and mentions `getAllCities()` / H2 integration tests (neither exists). |
| `FORGOT_PASSWORD_FEATURE.md` (73 lines) | Explains the Forgot Password implementation. | • Claims `sendForgotPasswordEmail` uses `AuthEmailTemplate/forgotPassword.html` (actually `MailServiceImpl` sends an inline Java HTML string and ignores `forgotPassword.html`).<br>• Shows reset URL on port `8080` (`MailServiceImpl` uses `8085`). |
| `JWT_WORKFLOW.md` (244 lines) | Explains registration, login, and JWT filter validation with Mermaid diagrams. | • Accurately describes the 6-month expiry and `JwtFilter` flow, **but** omits that `JwtService` generates an ephemeral key in its constructor rather than using `${JWT_SECRET}`. |
| `EMAIL_TESTING_REPORT.md` (395 lines) | Summarizes the 12 unit + 9 integration tests and lists 3 bugs. | • Correctly flags commented-out payment receipt email in `PaymentController` line 49 and driver cancellation wrong recipient in `MailServiceImpl` line 285.<br>• Its "Issue 3" (`context.replace("{username}", username)` at `MailServiceImpl` line 69) refers to old code that has since been replaced with Thymeleaf `Context.setVariable("username", username)` (lines 44 & 72).<br>• Does **not** catch the additional bug in `sendBookedTripReminderToPassenger` (lines 193 & 211) or the broken Thymeleaf syntax in `paymentReceiptForPassenger.html` line 89. |
| `INTERVIEW_QA.md` (997 lines) | 32 Q&As explaining Spring Boot concepts via Chaloo examples. | • Treats conceptual patterns (pessimistic DB locking on last seat, `MethodArgumentNotValidException` handler, Redis caching, port `8080` + `/api` context path, composite DB indexes, `SeatUnavailableException`) as implemented, whereas the actual code uses `IllegalStateException`, no pessimistic lock, `ConcurrentMapCacheManager`, and port `8085`. |

---

## 12.3 Master "Future-Me" Bug & Gotcha Registry

Before modifying, debugging, or deploying Chaloo, check this consolidated table of verified runtime issues across the codebase:

### Critical Runtime Failures & Security Traps
1. **Ephemeral JWT Signing Key (`JwtService.java` lines 35–40)**: `JwtService` generates a new random `HmacSHA256` secret on every JVM startup and ignores `jwt.secret`. Every server restart invalidates all issued JWTs.
2. **Payment Creation Crash (`PaymentServiceImpl.java` line 38)**: `@CachePut(value = "payments", key = "#result.id")` fails at runtime with `SpelEvaluationException` because `PaymentDTO` has no `id` field.
3. **`@Modifying` on `SELECT` Queries (`TripRepository.java` lines 22, 28, 37)**: `getBySourceAndDestination`, `findByDriverId`, and `getBySourceAndDestinationOrDate` have `@Modifying`, breaking `/api/v1/trip/getSD`, `/sourceAndDestDate`, `/getByDriverName`, and `/updateowntrip` at runtime.
4. **Role Prefix Requirement (`UserPrinciple.java` line 21 + `@PreAuthorize`)**: Roles stored in `users.role` **must** include `"ROLE_"` (e.g., `ROLE_PASSENGER`, `ROLE_DRIVER`, `ROLE_ADMIN`), otherwise every `@PreAuthorize("hasAnyRole(...)")` returns `403 Forbidden`.
5. **Registration Duplicate Check Inverted + Always True (`UserController.java` line 41 + `UserServiceImpl.java` line 126)**: `Optional<List<User>>.isPresent()` is always `true`, and `!true` is `false`, so duplicate checks never trigger cleanly and `register()` returns the raw `User` entity containing the BCrypt password hash.
6. **Cache Type Collisions**:
   - `"users"`: `addUser` caches `User` while `getOneUser(Long)` caches `Optional<UserDTO>` under the same `Long` key.
   - `"cars"`: `updateCar` caches `Car` while `getOneCar` caches `Optional<Car>` under the same `Long` key.
   - `"bookings"` / `"trips"`: `BookingServiceImpl.addBooking` writes `Booking` into **both** `"bookings"` and `"trips"` caches, while `BookingServiceImpl.getOne` caches `Optional<Booking>`.
7. **Email Recipient & Template Bugs**:
   - `MailServiceImpl.sendBookedTripReminderToPassenger` (lines 193, 211) emails the **driver** instead of the passenger.
   - `MailServiceImpl.sendBookingCancellationToDriverEmail` (lines 285, 292) emails the **passenger** instead of the driver.
   - `BookingController.cancelBooking` (lines 98–99) calls `sendBookingCancellationToPassengerEmail` twice and never calls `sendBookingCancellationToDriverEmail`.
   - `PaymentReceiptEmail/paymentReceiptForPassenger.html` (lines 71, 89) references nonexistent `receipt.transactionId` and contains broken Thymeleaf syntax `th:text="$	receipt.getAmount()}"`.
   - `EmailScheduling` (lines 34, 57) uses `cron = "0 30 * * * *"` (hourly at `:30`) instead of `0 */30 * * * *` (every 30 minutes).
8. **Audit Filter Hazards (`UniqueIdFilter.java` + `APILogs.java`)**:
   - `APILogs.request` is `VARCHAR(255)` and never truncated (request bodies > 255 bytes fail DB insert and abort `copyBodyToResponse()`, causing client 500s; plaintext login/register passwords can also be persisted in `apilogs`).
   - `UniqueIdFilter` line 64 shifts SLF4J log placeholders by passing `startTime` as the first argument before `URL`.
   - `JwtFilter` throws `ExpiredJwtException` / `SignatureException` before `DispatcherServlet`, bypassing `GlobalExceptionHandler`.

### Moderate Bugs & Drift
9. **`TripMapper.tripToTripDto(Trip)` (line 44)**: Returns `trip.getTotalSeats()` in the `availableSeats` field for single-trip responses.
10. **Booking Status & Seat Restoration (`BookingServiceImpl.java` line 136 + `BookingRepository.java` line 22)**: Cancellation and reminder queries check `"CONFIRM"` (and set `"CANCEL"`), whereas `Booking` comments and `chalooAPIs.yml` use `"CONFIRMED"` / `"CANCELLED"`, and cancelling does not restore `trip.availableSeats`.
11. **Missing Controller Endpoint (`CarController.java` vs `chalooAPIs.yml`)**: `/api/v1/cars/updateowncar` is documented in `chalooAPIs.yml` / `.json` but absent in `CarController`.
12. **Dual SLF4J Providers (`pom.xml` line 62)**: `slf4j-simple` is declared alongside Spring Boot's default `logback-classic` + `logback.xml`.
13. **Broken Assertions in `BookingServiceImplTest.java`**: `addBookingTest`, `getBookingByPassengerNameTest`, `cancelBookingTest`, and `getByTripIdTest` contain stubbing/cast/assertion defects when executed directly.
