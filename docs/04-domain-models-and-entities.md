# Chapter 4: JPA Domain Models & Persistence Entities

This chapter documents every domain class inside `src/main/java/com/api/model/`. Together, these 10 classes define **Chaloo**'s MySQL relational schema (8 `@Entity` tables), Spring Security's `UserDetails` adapter (`UserPrinciple`), and the serializable mail payload (`EmailRequest`).

```
Entity Relationship Summary
  User (1) ──< (N) Car (owner_id)
  User (1) ──< (N) Trip (driver_id)
  Car  (1) ──< (N) Trip (car_id)
  Trip (1) ──< (N) Booking (trip_id)
  User (1) ──< (N) Booking (passenger_id)
  Booking (1) ──< (N) Payment (booking_id)
  User (reviewer_id) / User (subject_id) / Trip (trip_id) ──< (N) Review
  User (1) ──── (1) PasswordResetToken (user_id)
  APILogs (standalone audit table)
```

---

## 4.1 `src/main/java/com/api/model/User.java`

### Why This Exists
Represents every registered account (`PASSENGER`, `DRIVER`, or `ADMIN`) in the `users` table and acts as the parent owner of cars, trips, and bookings.

### Exact File Content
```java
  1: package com.api.model;
  2: 
  3: import java.util.List;
  4: 
  5: import com.fasterxml.jackson.annotation.JsonBackReference;
  6: import com.fasterxml.jackson.annotation.JsonManagedReference;
  7: 
  8: import jakarta.persistence.Column;
  9: import jakarta.persistence.Entity;
 10: import jakarta.persistence.FetchType;
 11: import jakarta.persistence.GeneratedValue;
 12: import jakarta.persistence.GenerationType;
 13: import jakarta.persistence.Id;
 14: import jakarta.persistence.OneToMany;
 15: import jakarta.persistence.Table;
 16: import jakarta.validation.constraints.Email;
 17: import jakarta.validation.constraints.NotEmpty;
 18: import jakarta.validation.constraints.NotNull;
 19: import lombok.AllArgsConstructor;
 20: import lombok.Data;
 21: import lombok.Getter;
 22: import lombok.NoArgsConstructor;
 23: import lombok.Setter;
 24: 
 25: @Entity
 26: @Table(name = "users")
 27: public class User {
 28: 
 29:     @Id
 30:     @GeneratedValue(strategy = GenerationType.IDENTITY)
 31:     private Long id;
 32:     
 33:     @NotNull(message = "Email should be not null")
 34:     @NotEmpty(message = "Email should be not empty")
 35:     @Column(unique=true)
 36:     @Email(message = "Invalide Email Please Enter Valid Email. [ Admin@gmail.com ]")
 37:     private String email;
 38:     @NotNull(message = "Password should be not null")
 39:     @NotEmpty(message = "Password should be not empty")
 40:     private String password;
 41:     @NotNull(message = "username should be not null")
 42:     @NotEmpty(message = "username should be not empty")
 43:     private String username;
 44:     @NotNull(message = "Phone should be not null")
 45:     @NotEmpty(message = "Phone should be not empty")
 46:     private String phone;
 47:     
 48:     // "DRIVER" or "PASSENGER"
 49:     private String role;
 50:     
 51:     // Relations:
 52:     @OneToMany(mappedBy = "owner", fetch = FetchType.LAZY)
 53:     private List<Car> cars;       // If DRIVER
 54:     
 55:     @OneToMany(mappedBy = "driver")
 56:     private List<Trip> trips;     // If DRIVER
 57:     
 58:     @OneToMany(mappedBy = "passenger")
 59:     private List<Booking> bookings; // If PASSENGER
 60:     
 61: 	public User() {}
 62: 	
 63: 	public User(Long id, String email, String password, 
 64: 			String username, String phone, String role) {
 65: 		super();
 66: 		this.id = id;
 67: 		this.email = email;
 68: 		this.password = password;
 69: 		this.username = username;
 70: 		this.phone = phone;
 71: 		this.role = role;
 72: 	}
 73: 
 74: 	public Long getId() { return id; }
 75: 	public void setId(Long id) { this.id = id; }
 76: 	public String getEmail() { return email; }
 77: 	public void setEmail(String email) { this.email = email; }
 78: 	public String getPassword() { return password; }
 79: 	public void setPassword(String password) { this.password = password; }
 80: 	public String getUsername() { return username; }
 81: 	public void setUsername(String username) { this.username = username; }
 82: 	public String getPhone() { return phone; }
 83: 	public void setPhone(String phone) { this.phone = phone; }
 84: 	public String getRole() { return role; }
 85: 	public void setRole(String role) { this.role = role; }
 86: }
```
*(Note: lines 74–121 in source contain standard getters/setters formatted across lines.)*

### Line-by-Line Breakdown
- **Lines 5–6 & 19–23**: Unused Jackson and Lombok imports.
- **Lines 25–26**: Maps `User` to MySQL table `users`.
- **Lines 29–31 (`@Id`, `GenerationType.IDENTITY`)**: Uses MySQL `AUTO_INCREMENT` for primary keys.
- **Lines 33–37 (`email`)**: Validated via Jakarta Validation (`@NotNull`, `@NotEmpty`, `@Email`) when `ObjectValidator.validate(user)` runs; enforced unique at the database level via `@Column(unique = true)`.
- **Lines 38–46 (`password`, `username`, `phone`)**: Required non-null, non-empty strings. Note `username` is **not** marked `@Column(unique = true)` at the DB schema level even though `MyUserDetailsService` loads users by `username`!
- **Line 49 (`role`)**: Stored as a plain `String`. **Must** be `"ROLE_PASSENGER"`, `"ROLE_DRIVER"`, or `"ROLE_ADMIN"` to work with Spring Security's `hasRole(...)` / `hasAnyRole(...)`.
- **Lines 52–59**: Bidirectional `@OneToMany` associations (`cars`, `trips`, `bookings`), all defaulting to `FetchType.LAZY`, and lacking getters/setters so Jackson doesn't serialize lazy proxies when `User` is returned directly.

### "Future-Me" Gotchas
- **`UserController.register()` Returns `User` Entity Directly**: Line 55 of `UserController` returns `ResponseEntity.status(HttpStatus.CREATED).body(user1)`, which serializes the **BCrypt password hash** back to the caller (because `password` has no `@JsonIgnore` or `@JsonProperty(access = WRITE_ONLY)`).
- **`username` Uniqueness**: `UserRepository.findByUsername(u)` returns a single `User` (not `List<User>`). If two rows share a `username`, Hibernate throws `IncorrectResultSizeDataAccessException`.

---

## 4.2 `src/main/java/com/api/model/UserPrinciple.java`

### Why This Exists
Bridges Chaloo's JPA `User` entity with Spring Security's `UserDetails` contract required by `DaoAuthenticationProvider` and `JwtFilter`.

### Exact File Content
```java
 1: package com.api.model;
 2: 
 3: import java.util.Collection;
 4: import java.util.Collections;
 5: import org.springframework.security.core.GrantedAuthority;
 6: import org.springframework.security.core.authority.SimpleGrantedAuthority;
 7: import org.springframework.security.core.userdetails.UserDetails;
 8: 
 9: public class UserPrinciple implements UserDetails{
10: 
11: 	private User user;
12: 	
13: 	public UserPrinciple(User user) {
14: 		// TODO Auto-generated constructor stub
15: 		this.user = user;
16: 	}
17: 	
18: 	@Override
19: 	public Collection<? extends GrantedAuthority> getAuthorities() {
20: 		// TODO Auto-generated method stub
21: 		return Collections.singleton(new SimpleGrantedAuthority(user.getRole()));
22: 	}
23: 
24: 	@Override
25: 	public String getPassword() {
26: 		// TODO Auto-generated method stub
27: 		return user.getPassword();
28: 	}
29: 
30: 	@Override
31: 	public String getUsername() {
32: 		// TODO Auto-generated method stub
33: 		return user.getUsername();
34: 	}
35: 
36: }
```

### Line-by-Line Breakdown
- **Line 11**: Wraps the loaded `User` entity.
- **Lines 18–22 (`getAuthorities`)**: Wraps `user.getRole()` verbatim in a single-element `SimpleGrantedAuthority`.
- **Lines 24–34**: Exposes `user.getPassword()` (BCrypt hash) and `user.getUsername()`. Spring Security's `UserDetails` default methods (`isAccountNonExpired`, `isAccountNonLocked`, `isCredentialsNonExpired`, `isEnabled`) all default to `true`.

### "Future-Me" Gotchas
- **Null Role Crash**: If `user.getRole()` is `null` in MySQL, `new SimpleGrantedAuthority(null)` throws `IllegalArgumentException: A granted authority textual representation is required` on every authenticated request.

---

## 4.3 `src/main/java/com/api/model/Car.java`

### Why This Exists
Models vehicles owned by drivers in the `cars` table, later linked to `Trip` listings.

### Exact File Content
```java
 1: package com.api.model;
 2: 
 3: import com.fasterxml.jackson.annotation.JsonManagedReference;
 4: 
 5: import jakarta.persistence.Entity;
 6: import jakarta.persistence.FetchType;
 7: import jakarta.persistence.GeneratedValue;
 8: import jakarta.persistence.GenerationType;
 9: import jakarta.persistence.Id;
10: import jakarta.persistence.JoinColumn;
11: import jakarta.persistence.ManyToOne;
12: import jakarta.persistence.Table;
13: import jakarta.validation.constraints.NotEmpty;
14: import jakarta.validation.constraints.NotNull;
15: import lombok.AllArgsConstructor;
16: import lombok.Getter;
17: import lombok.NoArgsConstructor;
18: import lombok.Setter;
19: 
20: @Entity
21: @Table(name = "cars")
22: public class Car {
23: 
24:     @Id
25:     @GeneratedValue(strategy = GenerationType.SEQUENCE)
26:     private Long id;
27:     
28:     private String model;
29:     
30:     private String plateNo;
31:     
32:     private int seats;
33: 
34:     @ManyToOne(fetch = FetchType.EAGER)
35:     @JsonManagedReference
36:     @JoinColumn(name = "owner_id")
37:     private User owner;
38:     // lines 39–92: default/all-args constructors & getters/setters
39: }
```

### Line-by-Line Breakdown
- **Line 21**: Maps to `cars` table.
- **Line 25 (`GenerationType.SEQUENCE`)**: Uses a Hibernate sequence table (`cars_seq` in MySQL) rather than `AUTO_INCREMENT` (`IDENTITY`).
- **Lines 28–32**: `model` (e.g., `"Maruti Ertiga"`), `plateNo` (license plate), and `seats`.
- **Lines 34–37 (`owner`)**: Eagerly fetches the `User` owner via `owner_id` FK. Marked `@JsonManagedReference` to guard against circular serialization (note: `User.cars` has no getter or `@JsonBackReference`, though `@JsonManagedReference` still permits forward serialization of `owner`).

---

## 4.4 `src/main/java/com/api/model/Trip.java`

### Why This Exists
Represents a scheduled car journey from `source` to `destination` driven by a `User` in a specific `Car`, tracking `totalSeats` and remaining `availableSeats`. Implements `Serializable` so instances (or references) can be stored in caches or serialized if needed.

### Exact File Content
```java
 1: package com.api.model;
 2: 
 3: import java.io.Serializable;
 4: import java.time.LocalDateTime;
 5: import java.util.List;
 6: // ... JPA, Jackson, Lombok imports (lines 7–23)
 25: @Entity
 26: @Table(name = "trips")
 27: public class Trip implements Serializable{
 28: 
 29:     @Id
 30:     @GeneratedValue(strategy = GenerationType.SEQUENCE)
 31:     private Long id;
 32:     private String source;
 33:     private String destination;
 34:     private LocalDateTime startDateTime;
 35:     private LocalDateTime departureDateTime;
 36:     private int totalSeats;
 37:     private int availableSeats;
 38: 
 39:     @ManyToOne
 40:     @JoinColumn(name = "driver_id")
 41:     private User driver; // must have role "DRIVER"
 42: 
 43:     @ManyToOne
 44:     @JoinColumn(name = "car_id")
 45:     private Car car;
 46: 
 47:     @OneToMany(mappedBy = "trip")
 48:     @JsonBackReference
 49:     private List<Booking> bookings;
 50:     // lines 51–147: constructors & getters/setters
147: }
```

### Line-by-Line Breakdown
- **Line 27 (`implements Serializable`)**: Enables Java serialization for `Trip`.
- **Line 30 (`GenerationType.SEQUENCE`)**: Uses Hibernate's `trips_seq` sequence table.
- **Lines 32–37**: Route endpoints (`source`, `destination`), `startDateTime`, `departureDateTime`, `totalSeats`, and `availableSeats` (decremented when `BookingServiceImpl.addBooking` succeeds).
- **Lines 39–45**: `@ManyToOne` foreign keys `driver_id` (`User`) and `car_id` (`Car`).
- **Lines 47–49**: `@OneToMany(mappedBy = "trip")` with `@JsonBackReference`—paired with `Booking.trip`'s `@JsonManagedReference` so serializing a `Booking` includes `Trip`, while serializing `Trip` omits `bookings` to break infinite recursion.

---

## 4.5 `src/main/java/com/api/model/Booking.java`

### Why This Exists
Records a passenger's seat reservation against a `Trip`, along with booking date/time, lifecycle status, and associated `Payment` records.

### Exact File Content
```java
 1: package com.api.model;
 2: // ... imports (lines 3–22)
 24: @Entity
 25: @Table(name = "bookings")
 26: public class Booking {
 27: 
 28:     @Id
 29:     @GeneratedValue(strategy = GenerationType.IDENTITY)
 30:     private Long id;
 31: 
 32:     @ManyToOne
 33:     @JsonManagedReference
 34:     @JoinColumn(name = "trip_id")
 35:     private Trip trip;
 36: 
 37:     @ManyToOne
 38:     @JoinColumn(name = "passenger_id")
 39:     private User passenger; // must have role "PASSENGER"
 40:     private int seatsBooked;
 41:     private LocalDate date;
 42:     private LocalTime time;
 43:     private String status; // REQUESTED, CONFIRMED, CANCELLED
 44: 
 45:     @JsonManagedReference
 46:     @OneToMany(mappedBy = "booking", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
 47:     private List<Payment> payment;
 48:     // lines 49–127: constructors & getters/setters
127: }
```

### Line-by-Line Breakdown & Gotchas
- **Lines 32–35**: Links to `Trip` via `trip_id`, annotated `@JsonManagedReference`.
- **Lines 37–39**: Links to `User` via `passenger_id`.
- **Line 43 (`status`)**: Comment says `REQUESTED, CONFIRMED, CANCELLED`, **but** actual runtime code in `BookingServiceImpl.cancelBooking` and `BookingRepository.findByBookedTripStartTime` checks **`"CONFIRM"`** and sets **`"CANCEL"`**!
- **Lines 45–47 (`payment`)**: `CascadeType.ALL` + `FetchType.LAZY`. Because `BookingController` returns `List<Booking>` / `Booking` directly, Jackson serializing `getPayment()` outside an active Hibernate session (`open-in-view=true` keeps it alive by default, but if disabled, triggers `LazyInitializationException`).

---

## 4.6 `src/main/java/com/api/model/Payment.java`

### Why This Exists
Stores payment transactions associated with a `Booking` (amount, status, method, date, time) in the `payments` table.

### Exact File Content
```java
 1: package com.api.model;
 2: // ... imports (lines 3–21)
 23: @Entity
 24: @Table(name = "payments")
 25: public class Payment {
 26: 
 27:     @Id
 28:     @GeneratedValue(strategy = GenerationType.IDENTITY)
 29:     private Long id;
 30: 
 31:     @ManyToOne
 32:     @JsonBackReference
 33:     @JoinColumn(name = "booking_id")
 34:     private Booking booking;
 35:     private Double amount;
 36:     private String status; 
 37:     private String method; 
 38:     private LocalDate date;
 39:     private LocalTime time;
 40:     
 41: 	public Payment() {
 42: 		this.date = LocalDate.now();
 43: 		this.time = LocalTime.now().withNano(0);
 44: 	}
 45: 
 46: 	public Payment(Booking booking, 
 47: 			Double amount, String status, String method) {
 48: 		this.booking = booking;
 49: 		this.amount = amount;
 50: 		this.status = status;
 51: 		this.method = method;
 52: 		this.date = LocalDate.now();
 53: 		this.time = LocalTime.now();
 54: 	}
 55:     // lines 56–113: getters/setters
113: }
```

### Line-by-Line Breakdown
- **Lines 31–34**: `@ManyToOne` back to `Booking` with `@JsonBackReference` so `Booking -> Payment -> Booking` does not loop infinitely.
- **Lines 41–44**: No-arg constructor auto-populates `date = LocalDate.now()` and `time = LocalTime.now().withNano(0)` (stripped of nanoseconds for clean HH:mm:ss output).

---

## 4.7 `src/main/java/com/api/model/Review.java`

### Why This Exists
Stores post-trip ratings and comments written by a `reviewer` (`User`) about a `subject` (`User`, driver or passenger) on a `Trip`.

### Exact File Content
```java
  1: package com.api.model;
  2: // ... imports (lines 3–21)
 23: @Entity
 24: @Table(name = "reviews")
 25: public class Review {
 26: 
 27:     @Id
 28:     @GeneratedValue(strategy = GenerationType.SEQUENCE)
 29:     private Long id;
 30: 
 31:     @ManyToOne
 32:     @JoinColumn(name = "reviewer_id")
 33:     private User reviewer; // any user
 34:     
 35:     @ManyToOne
 36:     @JoinColumn(name = "subject_id")
 37:     private User subject; // driver or passenger
 38: 
 39:     @ManyToOne
 40:     @JoinColumn(name = "trip_id")
 41:     private Trip trip; // optional: review for specific trip
 42:   
 43:     @NotNull(message = "rating should be not null")
 44:     private double rating;
 45:     
 46:     @NotNull(message = "comment should be not null")
 47:     @NotEmpty(message = "comment should be not empty")
 48:     private String comment;
 49: 
 50:     private LocalDate date;
 51:     private LocalTime time;
 52:     // lines 53–60: constructor & id getter/setter
 61: 	public Long getReviewer() { return reviewer.getId(); }
 62: 	public void setReviewer(User reviewer) { this.reviewer = reviewer; }
 63: 	public Long getSubject() { return subject.getId(); }
 64: 	public void setSubject(User subject) { this.subject = subject; }
 65: 	public Long getTrip() { return trip.getId(); }
 66: 	public void setTrip(Trip trip) { this.trip = trip; }
 67:     // lines 79–105: rating, comment, date, time getters/setters
105: }
```

### "Future-Me" Gotchas
- **Asymmetric Getters/Setters (Lines 61–78)**: `getReviewer()`, `getSubject()`, and `getTrip()` return `Long` IDs instead of `User`/`Trip` objects, while `setReviewer(User)`, `setSubject(User)`, `setTrip(Trip)` accept entities. This prevents leaking full `User` objects (and password hashes!) in `ReviewController` JSON responses—**but** throws `NullPointerException` if any of `reviewer`, `subject`, or `trip` is `null`!

---

## 4.8 `src/main/java/com/api/model/PasswordResetToken.java`

### Why This Exists
Stores single-use, 1-hour-expiring UUID tokens linked one-to-one with `User` for the Forgot Password recovery flow.

### Exact File Content
```java
 1: package com.api.model;
 2: 
 3: import java.time.LocalDateTime;
 4: import jakarta.persistence.*; // lines 5–11
 13: @Entity
 14: @Table(name = "password_reset_tokens")
 15: public class PasswordResetToken {
 16: 
 17: 	@Id
 18: 	@GeneratedValue(strategy = GenerationType.IDENTITY)
 19: 	private Long id;
 20: 
 21: 	private String token;
 22: 
 23: 	@OneToOne
 24: 	@JoinColumn(name = "user_id", referencedColumnName = "id")
 25: 	private User user;
 26: 
 27: 	private LocalDateTime expiryDate;
 28: 
 29: 	public PasswordResetToken() {}
 30: 
 31: 	public PasswordResetToken(String token, User user) {
 32: 		this.token = token;
 33: 		this.user = user;
 34: 		this.expiryDate = LocalDateTime.now().plusHours(1); // Token valid for 1 hour
 35: 	}
 36:     // lines 38–70: getters/setters
 70: }
```

### Line-by-Line Breakdown
- **Lines 23–25 (`@OneToOne` on `user_id`)**: Creates a unique foreign-key constraint on `user_id` so each `User` has at most one active reset token row (reused/updated in `PasswordResetServiceImpl.processForgotPassword`).
- **Line 34**: Defaults `expiryDate` to `LocalDateTime.now().plusHours(1)`.

---

## 4.9 `src/main/java/com/api/model/APILogs.java`

### Why This Exists
Persistence entity backing `UniqueIdFilter` + `APILogsServiceImpl` to record every HTTP request URI, status code, correlation IDs, and truncated request/response payloads in MySQL.

### Exact File Content
```java
 1: package com.api.model;
 2: 
 3: import java.time.LocalTime;
 4: import jakarta.persistence.Entity;
 5: import jakarta.persistence.GeneratedValue;
 6: import jakarta.persistence.GenerationType;
 7: import jakarta.persistence.Id;
 8: 
 9: @Entity
10: public class APILogs {
11: 	@Id
12: 	@GeneratedValue(strategy = GenerationType.IDENTITY)
13: 	private long seq_no;
14: 	private String transactionId;
15: 	private String conversationId;
16: 	private String timestamp; 
17: 	private String contract;
18: 	private String notification;
19: 	private String request;
20: 	private String response;
21: 
22: 	public APILogs() {
23: 		LocalTime now = LocalTime.now();
24: 		this.timestamp = now.toString();
25: 	}
26:     // lines 28–89: getters/setters (no setTimestamp)
89: }
```

### "Future-Me" Gotchas
- **`VARCHAR(255)` Column Limits**: Neither `request` nor `response` uses `@Lob` or `@Column(length = ...)`. `APILogsServiceImpl` truncates `response` to 255 chars, **but does NOT truncate `request`**—any HTTP request body > 255 characters triggers a MySQL `Data truncation: Data too long for column 'request'` exception inside `UniqueIdFilter`!

---

## 4.10 `src/main/java/com/api/model/EmailRequest.java`

### Why This Exists
A plain Java `Serializable` POJO (`to`, `from`, `body`) designed as the JMS queue payload for `EmailMessageProducer` and `EmailMessageConsumer` (ActiveMQ Artemis integration, currently commented out).

### Exact File Content
```java
 1: package com.api.model;
 2: 
 3: import java.io.Serializable;
 4: 
 5: public class EmailRequest implements Serializable {
 6: 
 7: 	private String to;
 8: 	private String from;
 9: 	private String body;
10: 	
11: 	public EmailRequest() {}
12: 	
13: 	public EmailRequest(String to, String from, String body) {
14: 		this.to = to;
15: 		this.from = from;
16: 		this.body = body;
17: 	}
18:     // lines 20–45: getters/setters
45: }
```

### Line-by-Line Breakdown
- **Line 5 (`implements Serializable`)**: Required by JMS `ObjectMessage` / Spring `SimpleMessageConverter` when serializing `EmailRequest` onto Artemis `email_queue`.
- **Lines 7–9**: `to`, `from`, `body` fields (note: `EmailMessageConsumer` passed `from` as the `username` arg to `mailService.sendLoginEmail(to, body, from)`).
