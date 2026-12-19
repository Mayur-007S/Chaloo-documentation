# Chapter 10: Async Email, Cron Scheduling, JMS Stubs & Thymeleaf Templates

This chapter documents **Chaloo**'s notification subsystem: `MailService`, `MailServiceImpl`, `EmailScheduling`, the commented-out ActiveMQ Artemis JMS classes (`EmailMessageProducer`, `EmailMessageConsumer`), static email image assets (`EmailImages/email.png`), and all 10 Thymeleaf HTML templates.

---

## 10.1 `MailService.java` & `MailServiceImpl.java` (`com.api.mail.service`)

### Why This Exists
Delivers transactional HTML emails asynchronously on `emailExecutor` (Chapter 3) via `JavaMailSender` (Gmail SMTP STARTTLS on port 587) and `SpringTemplateEngine` (Thymeleaf).

### `MailService.java` (Interface, 32 lines)
```java
 1: package com.api.mail.service;
 2: // ... imports (lines 3–9)
11: public interface MailService {
13: 	public void sendRegistrationEmail(String to, String subject, String username) throws MessagingException, IOException;
15: 	public void confirmEmailtoPassenger(String passenger_email, Booking book) throws MessagingException;
17: 	public void confirmEmailtoDriver(Booking book) throws MessagingException;
19: 	public void sendTripReminderToDriver(Trip Trip) throws MessagingException;
21: 	public void sendBookedTripReminderToPassenger(Booking booking) throws MessagingException;
23: 	public void sendPaymentReceiptToPassengerEmail(Payment payment) throws MessagingException;
25: 	public void sendBookingCancellationToDriverEmail(Booking booking) throws MessagingException;
27: 	public void sendBookingCancellationToPassengerEmail(Booking booking) throws MessagingException;
29: 	public void sendForgotPasswordEmail(String to, String token) throws MessagingException;
31: 	public void sendLoginEmail(String to, String subject, String username);
32: }
```

### `MailServiceImpl.java` (344 lines) — Method-by-Method Breakdown
- **Constructor (Lines 25–28)**: Injects `JavaMailSender` and `SpringTemplateEngine`.
- **Every Method Annotated `@Async("emailExecutor")`**: Runs on `email-1..5` worker threads, catching all exceptions internally and logging them (never propagating SMTP failures back to controllers).
- **1. `sendRegistrationEmail` (Lines 30–57)**: Processes `AuthEmailTemplate/register-success` with `Context("username", username)` and sends multipart UTF-8 HTML (`MimeMessageHelper(message, true, "UTF-8")`).
- **2. `sendLoginEmail` (Lines 59–85)**: Processes `AuthEmailTemplate/login-success` with `Context("username", username)`.
- **3. `confirmEmailtoPassenger` (Lines 87–121)**: Builds a `Map<String, String> template` (`title`, `mainheading`, `heading`, `describtion`, `footerdescribtion`, `warning`, `buttontext`), sets `book` & `template`, renders `BookEmailTemplate/PassengerEmailTemplate`, and sends to `passenger_email`.
- **4. `confirmEmailtoDriver` (Lines 123–146)**: Extracts `book.getTrip().getDriver().getEmail()`, sets `book`, renders `BookEmailTemplate/DriverEmailTemplate`.
- **5. `sendTripReminderToDriver` (Lines 148–183)**: Sets `trip` and reminder `template` map, renders `BookEmailTemplate/ReminderForDriver`, sends to `trip.getDriver().getEmail()`.
- **6. `sendBookedTripReminderToPassenger` (Lines 185–222)**: Reuses `BookEmailTemplate/PassengerEmailTemplate` with reminder copy.
  - **CRITICAL BUG (Lines 193 & 211)**: Reads `String driver_email = booking.getTrip().getDriver().getEmail();` and calls `helper.setTo(driver_email);`! The passenger's reminder is sent to the **driver** instead of `booking.getPassenger().getEmail()`!
- **7. `sendPaymentReceiptToPassengerEmail` (Lines 224–249)**: Sets `receipt`, renders `PaymentReceiptEmail/paymentReceiptForPassenger`, sends to `receipt.getBooking().getPassenger().getEmail()`. *(Currently unreachable from `PaymentController` line 49 where the call is commented out.)*
- **8. `sendBookingCancellationToPassengerEmail` (Lines 251–275)**: Sets `booking`, renders `CancelTripBookingEmail/cancelTripBookingforPassenger`, sends to `booking.getPassenger().getEmail()`.
- **9. `sendBookingCancellationToDriverEmail` (Lines 277–302)**: Sets `booking`, renders `CancelTripBookingEmail/cancelTripBookingForDriver`.
  - **CRITICAL BUG (Lines 285 & 292)**: Sets `String email = booking.getPassenger().getEmail();` instead of `booking.getTrip().getDriver().getEmail()`!
- **10. `sendForgotPasswordEmail` (Lines 304–342)**: Constructs an inline Java text-block HTML message (`"""..."""`) containing the raw UUID reset token and `http://localhost:8085/api/v1/user/reset-password` instructions—**bypassing** `AuthEmailTemplate/forgotPassword.html` completely! Also line 312 builds unused `resetLink`.

---

## 10.2 `EmailScheduling.java`

### Why This Exists
Periodic cron scheduler intended to remind drivers and passengers of trips departing within the next 30 minutes.

### Exact File Content
```java
 1: package com.api.mail.service;
 2: // ... imports (lines 3–18)
 20: @Component
 21: public class EmailScheduling {
 23: 	private static final Logger logger = LoggerFactory.getLogger(EmailScheduling.class);
 25: 	@Autowired private MailService mailService;
 28: 	@Autowired private TripRepository tripRepository;
 31: 	@Autowired private BookingRepository bookingRepository;
 34: 	@Scheduled(cron = "0 30 * * * *")
 35: 	public void sendTripReminderToDriver() {
 37: 		logger.info("⏰ Running Trip Reminder Scheduler (Driver)");
 39: 		List<Trip> trips = tripRepository.findByInTimeMinutes(30);
 42: 		if (trips.isEmpty()) {
 43: 			logger.info("No trips starting in next 30 minutes.");
 44: 			return;
 45: 		}
 47: 		for (Trip trip : trips) {
 48: 			try {
 49: 				mailService.sendTripReminderToDriver(trip);
 50: 				logger.info("📨 Reminder sent for tripId={}", trip.getId());
 51: 			} catch (MessagingException ex) {
 52: 				logger.error("❌ Failed to send reminder for TripId={}", trip.getId(), ex);
 53: 			}
 54: 		}
 55: 	}
 57: 	@Scheduled(cron = "0 30 * * * *")
 58: 	public void sendBookedTripReminderToPassenger() {
 60: 		logger.info("⏰ Running Trip Reminder Scheduler (Passenger)");
 62: 		List<Booking> booking = bookingRepository.findByBookedTripStartTime(30);
 65: 		if (booking.isEmpty()) {
 66: 			logger.info("No trips starting in next 30 minutes.");
 67: 			return;
 68: 		}
 70: 		for (Booking book : booking) {
 71: 			try {
 72: 				mailService.sendBookedTripReminderToPassenger(book);
 73: 				logger.info("📨 Reminder sent for BookingId={}", book.getId());
 74: 			} catch (MessagingException ex) {
 75: 				logger.error("❌ Failed to send reminder for BookingId={}", book.getId(), ex);
 76: 			}
 77: 		}
 78: 	}
 79: }
```

### "Future-Me" Gotchas
1. **Cron Expression Bug (Lines 34 & 57)**: `@Scheduled(cron = "0 30 * * * *")` runs **once per hour at `:30`** (01:30, 02:30, ...), NOT every 30 minutes (`0 */30 * * * *`). Any trip starting between `:01` and `:30` of the following hour is completely missed!
2. **Duplicate Reminders**: There is no `reminderSent` flag on `Trip` or `Booking`; if scheduled more frequently than every 30 minutes, users would receive repeat reminders.

---

## 10.3 `EmailMessageProducer.java` & `EmailMessageConsumer.java` (`com.api.messaging`)

### Why This Exists
Stubbed Apache ActiveMQ Artemis JMS producer (`JmsTemplate.convertAndSend("email_queue", emailRequest)`) and consumer (`@JmsListener(destination = "email_queue")`). Both files are **completely wrapped in `/* ... */` block comments**, matching the commented-out `spring-boot-starter-artemis` dependency in `pom.xml`. They remain in the codebase as a documented migration path from in-process `@Async` email threads to persistent broker-backed email queues.

---

## 10.4 Static Assets & Thymeleaf HTML Templates (`src/main/resources/`)

### Static Image (`static/EmailImages/email.png`)
Stored in classpath static resources (`src/main/resources/static/EmailImages/email.png`). Note that `PassengerEmailTemplate.html` references `<img src="./email.png">`, which **will not resolve in email clients** (Gmail/Outlook cannot load relative `./email.png` paths without a CID inline attachment via `helper.addInline(...)` or a public HTTPS URL).

### Inventory of All 10 Thymeleaf Templates (`templates/`)

| Template Path | Used By | Thymeleaf Variables Expected | Known Bugs / Broken Expressions |
| :--- | :--- | :--- | :--- |
| `AuthEmailTemplate/register-success.html` | `MailServiceImpl.sendRegistrationEmail` | `${username}` | Clean. |
| `AuthEmailTemplate/login-success.html` | `MailServiceImpl.sendLoginEmail` | `${username}` | Clean. |
| `AuthEmailTemplate/forgotPassword.html` | **Unused** (`MailServiceImpl` uses inline HTML) | `${resetLink}` | Clean template, unused by code. |
| `BookEmailTemplate/PassengerEmailTemplate.html` | `confirmEmailtoPassenger` & `sendBookedTripReminderToPassenger` | `${template.get(...)}`, `${book.getId()}`, `${book.getPassenger().getUsername()}`, `${book.getTrip().getSource()}`, `${book.getTrip().getDestination()}`, `${book.getDate()}`, `${book.getTime()}`, `${book.getTrip().getDriver().getUsername()}` | Line 119 prints `${book.getDate().getDayOfYear()}` in `© ... Chaloo`; `<img src="./email.png">` broken in email clients; CTA `<a href="">` empty. |
| `BookEmailTemplate/DriverEmailTemplate.html` | `confirmEmailtoDriver` | `${book.getTrip().getDriver().getUsername()}`, `${book.getId()}`, `${book.getPassenger().getUsername()}`, `${book.getTrip().getSource()}`, `${book.getTrip().getDestination()}`, `${book.getDate()}`, `${book.getTime()}`, `${book.getSeatsBooked()}`, `${year}` | `${year}` never set in `Context` (renders blank); `${book.getId()}` is `null` because `sendNotification` runs before `repository.save(book)`. |
| `BookEmailTemplate/ReminderForDriver.html` | `sendTripReminderToDriver` | `${template.get(...)}`, `${trip.getDriver().getUsername()}`, `${trip.getId()}`, `${trip.getSource()}`, `${trip.getDestination()}`, `${trip.getStartDateTime()}`, `${trip.getAvailableSeats()}`, `${trip.getTotalSeats()}`, `${year}` | `${year}` never set in `Context`. |
| `CancelTripBookingEmail/cancelTripBookingforPassenger.html` | `sendBookingCancellationToPassengerEmail` | `${booking.getPassenger().getUsername()}`, `${booking.getId()}`, `${booking.getTrip().getSource()}`, `${booking.getTrip().getDestination()}`, `${booking.getDate()}`, `${booking.getTime()}`, `${cancelReason}` | `${cancelReason}` never set in `Context`; `<img src="">` empty. |
| `CancelTripBookingEmail/cancelTripBookingForDriver.html` | `sendBookingCancellationToDriverEmail` | `${booking.getTrip().getDriver().getUsername()}`, `${tripId}`, `${booking.getTrip().getSource()}`, `${booking.getTrip().getDestination()}`, `${booking.getTime()}`, `${year}` | `${tripId}` & `${year}` never set; line 82 prints `${booking.getTime()} + ', ' + ${booking.getTime()}` (time twice, omits date). |
| `PaymentReceiptEmail/paymentReceiptForPassenger.html` | `sendPaymentReceiptToPassengerEmail` | `${receipt.getBooking().getPassenger().getUsername()}`, `${receipt.getId()}`, `${receipt.transactionId}`, `${receipt.getMethod()}`, `${receipt.getDate()}`, `${receipt.getAmount()}` | **Broken SpEL**: line 71 references nonexistent `Payment.transactionId` (throws `SpelEvaluationException`); line 89 has `th:text="$	receipt.getAmount()}"` (missing `{` after `$`, Thymeleaf `TemplateInputException`!). |
| `email-test-dashboard.html` | `AdminController.emailTestDashboard` | `${totalEmailTypes}`, `${totalUnitTests}`, `${totalIntegrationTests}`, `${totalBugs}`, `${testCases}` (`title`, `badgeType`, `status`, `description`, `details`) | Interactive dashboard using CSS Grid, `IntersectionObserver` scroll reveal, and `navigator.clipboard.writeText(...)` test command buttons. |
