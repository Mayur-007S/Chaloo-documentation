# Chapter 5: Data Transfer Objects (DTOs) & Mapping Layer

Chaloo separates API payloads from JPA persistence models using Java 21 `record` DTOs (plus two validation-annotated POJOs for password recovery) inside `com.api.dto`, paired with Spring `@Component` mapper classes inside `com.api.dto.mapper`.

---

## 5.1 DTO Records & Request Classes (`com.api.dto`)

### 5.1.1 `LoginUserDTO.java`
**Why This Exists:** Minimal immutable credentials payload for `POST /api/v1/user/login`.
```java
1: package com.api.dto;
2: 
3: public record LoginUserDTO(String username, String password) {
4: }
```
- **Line 3**: Java `record` generating constructor, `username()`, `password()`, `equals`, `hashCode`, and `toString`. Notice there are no Jakarta validation annotations here—even though `UserServiceImpl.verifyUser` passes it to `loginUserValidator.validate(user)`.

---

### 5.1.2 `UserDTO.java`
**Why This Exists:** Public-safe projection of `User` omitting `password`, `cars`, `trips`, and `bookings`.
```java
 1: package com.api.dto;
 2: 
 3: public record UserDTO(
 4: 		Long id,
 5: 		String email,
 6: 		String username,
 7: 		String phoneno,
 8: 		String role 
 9: 		) {
10: 
11: }
```
- **Lines 3–9**: Note the field rename: entity `User.phone` maps to `UserDTO.phoneno`!

---

### 5.1.3 `ForgotPasswordRequest.java`
**Why This Exists:** Request body for `POST /api/v1/user/forgot-password`, validated directly via `@Valid` in `PasswordResetController`.
```java
 1: package com.api.dto;
 2: 
 3: import jakarta.validation.constraints.Email;
 4: import jakarta.validation.constraints.NotBlank;
 5: 
 6: public class ForgotPasswordRequest {
 7: 	@Email(message = "Please provide a valid email address")
 8: 	@NotBlank(message = "Email is required")
 9: 	private String email;
10: 
11: 	public String getEmail() { return email; }
12: 	public void setEmail(String email) { this.email = email; }
13: }
```
- **Lines 7–9**: Enforces non-blank valid email syntax before `PasswordResetController.forgotPassword` runs. *(Gotcha: Spring MVC throws `MethodArgumentNotValidException` on `@Valid` failure, which `GlobalExceptionHandler` does **not** explicitly catch—so Spring Boot's default `ResponseEntityExceptionHandler` / BasicErrorController handles it instead of returning `ErrorResponse`.)*

---

### 5.1.4 `ResetPasswordRequest.java`
**Why This Exists:** Request body for `POST /api/v1/user/reset-password`, carrying the email reset token and new password.
```java
 1: package com.api.dto;
 2: 
 3: import jakarta.validation.constraints.NotBlank;
 4: import jakarta.validation.constraints.Size;
 5: 
 6: public class ResetPasswordRequest {
 7: 	@NotBlank(message = "Token is required")
 8: 	private String token;
 9: 
10: 	@NotBlank(message = "New password is required")
11: 	@Size(min = 6, message = "Password must be at least 6 characters long")
12: 	private String newPassword;
13:     // lines 14–30: getToken/setToken, getNewPassword/setNewPassword
30: }
```
- **Lines 7–12**: Requires a non-blank token and a new password of at least 6 characters.

---

### 5.1.5 `CarDTO.java`
**Why This Exists:** Request/response record for creating, updating, and listing cars without exposing full `User` entity fields.
```java
 1: package com.api.dto;
 2: 
 3: import jakarta.validation.constraints.NotBlank;
 4: import jakarta.validation.constraints.NotNull;
 5: import jakarta.validation.constraints.Positive;
 6: 
 7: public record CarDTO(
 8: 
 9: 	     Long id,
10: 
11: 	     @NotBlank(message = "model should not be blank")
12: 	     String model,
13: 
14: 	     @NotBlank(message = "plateNo should not be blank")
15: 	     String plateNo,
16: 
17: 	     @NotNull(message = "seats should not be null")
18: 	     @Positive(message = "seats must be positive")
19: 	     int seats,
20: 
21: 	     @NotNull(message = "ownerId should not be null")
22: 	     Long owner_id
23: 
24: 	) {}
```
- **Lines 17–19 (`@NotNull` on primitive `int seats`)**: `@NotNull` has no effect on primitive `int` (which defaults to `0`), while `@Positive` properly rejects `0` or negative values.
- **Line 22 (`owner_id`)**: Uses snake_case JSON key `owner_id`, matching `chalooAPIs.yml`.

---

### 5.1.6 `TripDTO.java`
**Why This Exists:** Flattened representation of `Trip` using `driver_id` and `car_id` foreign-key IDs instead of nested `User` and `Car` objects.
```java
 1: package com.api.dto;
 2: 
 3: import java.time.LocalDateTime;
 4: 
 5: import com.fasterxml.jackson.annotation.JsonFormat;
 6: 
 7: import jakarta.validation.constraints.NotEmpty;
 8: import jakarta.validation.constraints.NotNull;
 9: 
10: public record TripDTO (
11: 	Long tid,
12:     String source,
13:     String destination,
14:     LocalDateTime startDateTime,
15:     LocalDateTime departureDateTime,
16:     int totalSeats,
17:     int availableSeats,
18:     Long driver_id,
19:     Long car_id
20: ) {}
```
- **Lines 5, 7, 8**: Unused imports (`JsonFormat`, `NotEmpty`, `NotNull`).
- **Line 11 (`tid`)**: Named `tid` instead of `id` in JSON responses.

---

### 5.1.7 `BookDTO.java`
**Why This Exists:** Input DTO for `POST /api/v1/bookings/add`.
```java
 1: package com.api.dto;
 2: 
 3: import java.time.LocalDate;
 4: import java.time.LocalTime;
 5: 
 6: import jakarta.validation.constraints.NotEmpty;
 7: import jakarta.validation.constraints.NotNull;
 8: 
 9: public record BookDTO(
10: 		@NotNull(message = "source should be not null")  int trip_id,
11: 		@NotNull(message = "source should be not null")  int passenger_id,
12: 		@NotNull(message = "source should be not null")  int seatsBooked,
13: 		@NotNull(message = "source should be not null")  LocalDate date,
14: 		@NotNull(message = "source should be not null")  LocalTime time,
15: 		@NotNull(message = "source should be not null") 
16: 		@NotEmpty(message = "source should be not empty") String status) {
17: }
```
- **Gotchas**:
  1. Copy-pasted validation messages say `"source should be not null"` on every field!
  2. Primitive `int` fields (`trip_id`, `passenger_id`, `seatsBooked`) default to `0` if omitted in JSON, bypassing `@NotNull`.

---

### 5.1.8 `PaymentDTO.java`
**Why This Exists:** Input and output DTO for `PaymentController` endpoints.
```java
 1: package com.api.dto;
 2: 
 3: import java.time.LocalDate;
 4: import java.time.LocalTime;
 5: import com.api.model.Booking;
 6: 
 7: import jakarta.validation.constraints.NotEmpty;
 8: import jakarta.validation.constraints.NotNull;
 9: 
10: public record PaymentDTO( 
11: 		 @NotNull(message = "source should be not null")
12: 		 long booking_id,
13: 		 @NotNull(message = "source should be not null")
14: 	     Double amount,
15: 	     @NotNull(message = "source should be not null")
16: 	     @NotEmpty(message = "source should be not empty")
17: 	     String status,
18: 	     @NotNull(message = "source should be not null")
19: 	     @NotEmpty(message = "source should be not empty")
20: 	     String method,
21: 	     LocalDate date,
22: 	     LocalTime time
23: 		) {}
```
- **Gotcha**: `PaymentDTO` has **no `id` field**, yet `PaymentServiceImpl.addPayment` declares `@CachePut(value = "payments", key = "#result.id")`, causing a runtime SpEL evaluation failure!

---

### 5.1.9 `ReviewDTO.java`
**Why This Exists:** Request payload for `POST /api/v1/reviews/add`.
```java
 1: package com.api.dto;
 2: 
 3: import java.time.LocalDate;
 4: import java.time.LocalTime;
 5: 
 6: public record ReviewDTO(
 7: 		    int reviewer_id,
 8: 		    int subject_id,
 9: 		    int trip_id,
10: 		    double rating,
11: 		    String comment,
12: 		    LocalDate date,
13: 		    LocalTime time
14: 		) 
15: {}
```
- **Lines 7–9**: Note `int` IDs (not `long`), matching `UserService.getOneUser(int uid)` and `TripRepository.findById(int id)`.

---

## 5.2 Mapper Components (`com.api.dto.mapper`)

### 5.2.1 `UserMapper.java`
**Why This Exists:** Converts between `User` entities and `UserDTO` records, restoring the hashed password from MySQL when converting `UserDTO` back into a `User` entity reference.

```java
 1: package com.api.dto.mapper;
 2: 
 3: import java.util.List;
 4: 
 5: import org.springframework.beans.factory.annotation.Autowired;
 6: import org.springframework.stereotype.Component;
 7: 
 8: import com.api.dto.UserDTO;
 9: import com.api.model.User;
10: import com.api.repository.UserRepository;
11: import com.api.service.UserService;
12: 
13: @Component
14: public class UserMapper {
15: 	
16: 	@Autowired
17: 	private UserRepository repository;
18: 	
19: 	public UserDTO userToUserDTO(User user) {
20: 		UserDTO dto = new UserDTO(
21: 				user.getId(),
22: 				user.getEmail(),
23: 				user.getUsername(),
24: 				user.getPhone(),
25: 				user.getRole()
26: 				);
27: 		return dto;
28: 	}
29: 	
30: 	public List<UserDTO> userToUserDTO(List<User> user) {
31: 		List<UserDTO> dto = user.stream()
32: 				.map(us -> new UserDTO(
33: 				us.getId(),
34: 				us.getEmail(),
35: 				us.getUsername(),
36: 				us.getPhone(),
37: 				us.getRole()
38: 				))		
39: 				.toList();
40: 		
41: 		return dto;
42: 	}
43: 	
44: 	public User dtoTOuser(UserDTO dto) {
45: 		var user = new User();
46: 		user.setUsername(dto.username());
47: 		user.setEmail(dto.email());
48: 		user.setPhone(dto.phoneno());
49: 		user.setId(dto.id());
50: 		user.setRole(dto.role());
51: 		user.setPassword(repository.findPasswordByEmail(dto.email()));
52: 		return user;
53: 	}
54: }
```
- **Lines 19–28 (`userToUserDTO`)**: Null-unsafe! If `user` is `null` (for instance, when `UserRepository.findByEmail(...)` returns `null`), calling `user.getId()` throws `NullPointerException` (caught by `GlobalExceptionHandler` as `500` instead of `404`).
- **Lines 44–53 (`dtoTOuser`)**: Queries `repository.findPasswordByEmail(dto.email())` on every conversion so that downstream saves/validations (`TripServiceImpl.addTrip` runs `validator.validate(trip)`) don't wipe out the password.

---

### 5.2.2 `CarMapper.java`
**Why This Exists:** Maps `List<Car>` to `List<CarDTO>` for `CarController.getAllCars()`.
```java
 1: package com.api.dto.mapper;
 2: 
 3: import java.util.List;
 4: 
 5: import org.springframework.stereotype.Component;
 6: 
 7: import com.api.dto.CarDTO;
 8: import com.api.model.Car;
 9: 
10: @Component
11: public class CarMapper {
12: 
13: 	public List<CarDTO> carTOdto(List<Car> cars) {
14: 		List<CarDTO> cardto = cars.stream()
15: 				.map(c -> new CarDTO(
16: 						c.getId(), 
17: 						c.getModel(), 
18: 						c.getPlateNo(), 
19: 						c.getSeats(), 
20: 						c.getOwner().getId()
21: 						))
22: 				.toList();
23: 					
24: 		return cardto;
25: 	}
26: 	
27: }
```
- **Line 20**: Assumes `c.getOwner()` is non-null (throws `NullPointerException` if an orphan car exists).

---

### 5.2.3 `TripMapper.java`
**Why This Exists:** Converts between `Trip` and `TripDTO`, resolving `driver_id` and `car_id` via `UserService` and `CarService` when hydrating a `Trip` from a `TripDTO`.
```java
 1: package com.api.dto.mapper;
 2: // ... imports (lines 3–18)
 20: @Component
 21: public class TripMapper {
 22: 
 23: 	@Autowired private CarService carService;
 24: 	@Autowired private UserService userService;
 25: 	@Autowired private UserMapper userMapper;
 26: 	private Logger log = LoggerFactory.getLogger(TripMapper.class);
 27: 
 35: 	public TripDTO tripToTripDto(Trip trip) {
 36: 		log.info("Inside Trip to DTO Method");
 37: 		TripDTO tripdto = new TripDTO(
 38: 				trip.getId(),
 39: 			    trip.getSource(),
 40: 			    trip.getDestination(),
 41: 			    trip.getStartDateTime(),
 42: 			    trip.getDepartureDateTime(),
 43: 			    trip.getTotalSeats(),
 44: 			    trip.getTotalSeats(),
 45: 			    trip.getDriver().getId(),
 46: 			    trip.getCar().getId()
 47: 				);
 48: 			return tripdto;	
 49: 	}
 50: 	
 51: 	public List<TripDTO> tripToTripDto(List<Trip> trips) {
 52: 		log.info("Inside list Trip to list DTO Method");
 53: 		List<TripDTO> dto = trips.stream()
 54: 				.map(trip -> new TripDTO(
 55: 						trip.getId(), 
 56: 						trip.getSource(), 
 57: 						trip.getDestination(), 
 58: 						trip.getStartDateTime(),
 59: 						trip.getDepartureDateTime(),
 60: 						trip.getTotalSeats(), 
 61: 						trip.getAvailableSeats(), 
 62: 						trip.getDriver().getId(),
 63: 						trip.getCar().getId()))
 64: 				.collect(Collectors.toList());
 65: 			return dto;	
 66: 	}
 67: 
 69: 	public Trip tripDTOtoTrip(TripDTO dto) {
 70: 		log.info("Inside DTO to Trip Method");
 71: 		Trip trip = new Trip();
 72: 		trip.setSource(dto.source());
 73: 		trip.setStartDateTime(dto.startDateTime());
 74: 		trip.setDepartureDateTime(dto.departureDateTime());
 75: 		trip.setDestination(dto.destination());
 76: 		trip.setAvailableSeats(dto.availableSeats());
 77: 		trip.setTotalSeats(dto.totalSeats());
 78: 		var driver = userService.getOneUser(dto.driver_id())
 79: 				.orElseThrow(() -> new NotFoundException("Driver not found with id: " + dto.driver_id()));
 80: 		Car car = carService.getOneCar(dto.car_id())
 81: 				.orElseThrow(() -> new NotFoundException("Car not found with id: " + dto.car_id()));
 82: 
 83: 		trip.setDriver(userMapper.dtoTOuser(driver));
 84: 		trip.setCar(car);
 85: 		return trip;
 86: 	}
 87: }
```
- **CRITICAL BUG (Line 44)**: Single-object `tripToTripDto(Trip trip)` passes `trip.getTotalSeats()` for **both** `totalSeats` (line 43) and `availableSeats` (line 44)! Meanwhile, the list overload `tripToTripDto(List<Trip>)` (line 61) properly passes `trip.getAvailableSeats()`. As a result, single-trip lookups (`GET /search`, `POST /add`, `PUT /update`, `getOneTrip`) always report `availableSeats == totalSeats`!

---

### 5.2.4 `BookingMapper.java`
**Why This Exists:** Placeholder mapper bean (injected in `BookingServiceImplTest` or kept as a stub), with its `EntityToDto` method commented out because `BookingController` returns `Booking` entities directly.
```java
 1: package com.api.dto.mapper;
 2: 
 3: import org.slf4j.Logger;
 4: import org.slf4j.LoggerFactory;
 5: import org.springframework.stereotype.Component;
 6: 
 7: import com.api.dto.BookDTO;
 8: import com.api.model.Booking;
 9: 
10: @Component
11: public class BookingMapper {
12: 
13: 	private Logger log = LoggerFactory.getLogger(BookingMapper.class);
14: 	
15: 	/*
16: 	 * public BookDTO EntityToDto(Booking booking) { return new BookDTO(
17: 	 * booking.getId(), booking.getPassenger().getId(), booking.getSeatsBooked(),
18: 	 * booking.getDate(), booking.getTime(), booking.getStatus() ); }
19: 	 */
20: 	
21: 
22: }
```

---

### 5.2.5 `PaymentMapper.java`
**Why This Exists:** Converts `PaymentDTO` to `Payment` (looking up the `Booking` entity) and maps `Payment` / `List<Payment>` to `PaymentDTO`.
```java
 1: package com.api.dto.mapper;
 2: // ... imports (lines 3–13)
 15: @Component
 16: public class PaymentMapper {
 17: 	
 18: 	@Autowired
 19: 	private BookingRepository bookingRepository; 
 20: 
 21: 	private Logger log = LoggerFactory.getLogger(PaymentMapper.class);
 22: 	
 23: 	public Payment DTOtoEntity(PaymentDTO paymentdto) {
 24: 		log.info("Inside Payment mapper class: DTOtoEntity method ");
 25: 		Payment payment = new Payment();
 26: 		
 27: 		/* Optional<Booking> book = bookingService.getOne(paymentdto.booking_id()); */ 
 28: 		Booking book = bookingRepository.findAll().stream()
 29: 			.filter(p -> p.getId() != null && p.getId() == paymentdto.booking_id())
 30: 			.findFirst()
 31: 			.orElseThrow(() -> new NotFoundException("booking is not for the payment"));
 32: 		
 33: 		payment.setBooking(book);
 34: 		payment.setAmount(paymentdto.amount());
 35: 		payment.setMethod(paymentdto.method());
 36: 		payment.setStatus(paymentdto.status());
 37: 		
 38: 		return payment;
 39: 	}
 40: 	
 41: 	public PaymentDTO EntitytoDTO(Payment payment) {
 42: 		 log.info("Inside Payment mapper class EntitytoDTO method");
 43: 		PaymentDTO paymentdto = new PaymentDTO(
 44: 				 payment.getBooking().getId(),
 45: 			     payment.getAmount(),
 46: 			     payment.getStatus(),
 47: 			     payment.getMethod(),
 48: 			     payment.getDate(),
 49: 			     payment.getTime()
 50: 				);
 51: 		return paymentdto;
 52: 	}
 53: 	
 54: 	public List<PaymentDTO> EntitytoDTO(List<Payment> payment) {
 55: 		log.info("Inside Payment mapper class List EntitytoDTO method");
 56: 		if(payment.isEmpty()) {
 57: 			log.info("No payment found ");
 58: 		}
 59: 		List<PaymentDTO> paymentdtos = payment.stream()
 60: 			.map(pay -> new PaymentDTO
 61: 					(pay.getBooking().getId(), 
 62: 					pay.getAmount(), 
 63: 					pay.getStatus(), 
 64: 					pay.getMethod(), 
 65: 					pay.getDate(), 
 66: 					pay.getTime()))
 67: 			.collect(Collectors.toList());
 68: 		
 69: 		return paymentdtos;
 70: 	}
 71: 	
 72: }
```
- **Performance Gotcha (Line 28)**: `bookingRepository.findAll().stream()...` loads the **entire `bookings` table** into memory just to find one booking by `id`, instead of calling `bookingRepository.findById(paymentdto.booking_id())`!
- **Timestamp Behavior**: `DTOtoEntity` leaves `date` and `time` as initialized by `new Payment()` (`LocalDate.now()`, `LocalTime.now().withNano(0)`), ignoring any `date`/`time` supplied in `PaymentDTO`.
