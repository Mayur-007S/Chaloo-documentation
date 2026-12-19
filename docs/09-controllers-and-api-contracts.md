# Chapter 9: REST Controllers, Admin Dashboard & OpenAPI Contracts

This chapter documents every HTTP endpoint in `src/main/java/com/api/controller/` (9 controller classes) as well as the OpenAPI 3.0.0 specifications (`chalooAPIs.yml` and `chalooAPIs.json`).

---

## 9.1 `UserController.java` (`/api/v1/user`)

### Why This Exists
Handles public user registration (`/register`), JWT login (`/login`), and authenticated profile lookups by email or username.

### Exact File Content
```java
 1: package com.api.controller;
 2: // ... imports (lines 3–16)
 18: @RestController
 19: @RequestMapping("api/v1/user")
 20: public class UserController {
 21: 
 22: 	private UserService userService;
 23: 	private MailService mailService;
 24: 	@Email(message = "Email not correct please enter correct one!!!")
 25: 	private String email;
 26: 	private String phoneno;
 27: 	private Logger logger;
 28: 	private BCryptPasswordEncoder encoder;
 29: 
 30: 	public UserController(UserService userService, MailService mailService) {
 31: 		this.userService = userService;
 32: 		this.mailService = mailService;
 33: 		this.logger = LoggerFactory.getLogger(UserController.class);
 34: 		this.encoder = new BCryptPasswordEncoder(12);
 35: 	}
 36: 
 37: 	@PostMapping("/register")
 38: 	public ResponseEntity<?> register(@RequestBody User user) throws MessagingException, IOException {
 39: 		logger.info("Inside register method of UserController");
 40: 		email = user.getEmail();
 41: 		if (!userService.userExistOrNot(user)) {
 42: 			logger.info("username, email and phone no are alredy exist. " + "please login to continue!!!");
 43: 			return ResponseEntity.status(HttpStatus.BAD_REQUEST)
 44: 					.body("username, email and phone no are alredy exist." + " please login to continue!!!");
 45: 		}
 48: 		user.setPassword(encoder.encode(user.getPassword()));
 50: 		User user1 = userService.addUser(user);
 51: 		if (user1 != null) {
 52: 			mailService.sendRegistrationEmail(user.getEmail(), "SignIn Successfully.!!!", user.getUsername());
 53: 			return ResponseEntity.status(HttpStatus.CREATED).body(user1);
 54: 		}
 55: 		return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
 56: 	}
 58: 	@PostMapping("/login")
 59: 	public ResponseEntity<String> login(@RequestBody LoginUserDTO loginuser) throws MessagingException, IOException {
 60: 		logger.info("Inside login method of UserController");
 61: 		String result = userService.verifyUser(loginuser);
 62: 		if (!result.equalsIgnoreCase("Fail")) {
 63: 			var user = userService.UserByUsername(loginuser.username());
 64: 			mailService.sendLoginEmail(user.email(), "SignIn Successfully.!!!", user.username());
 65: 			return ResponseEntity.status(HttpStatus.CREATED).body(result);
 66: 		}
 67: 		logger.info("Exit from login method of UserController");
 68: 		return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
 69: 	}
 71: 	@PreAuthorize("hasAnyRole('PASSENGER', 'DRIVER', 'ADMIN')")
 72: 	@GetMapping("/getByEmail")
 73: 	public ResponseEntity<?> getUserByEmail(@RequestParam(name = "email", required = true) String emailInput) {
 74: 		logger.info("Inside get user by email user controller.");
 75: 		email = emailInput;
 76: 		var user = userService.UserByEmail(emailInput);
 77: 		if (user != null) {
 78: 			return ResponseEntity.status(HttpStatus.OK).body(user);
 79: 		}
 80: 		return ResponseEntity.status(HttpStatus.OK).body("Error: User not found with user " + emailInput);
 81: 	}
 83: 	@PreAuthorize("hasAnyRole('PASSENGER','DRIVER','ADMIN')")
 84: 	@GetMapping("/getByUsername")
 85: 	public ResponseEntity<?> getUserByUsername(@RequestParam(name = "username", required = true) String username) {
 86: 		logger.info("Inside get user by username in controller.");
 87: 		var user = userService.UserByUsername(username);
 88: 		if (user != null) {
 89: 			return ResponseEntity.status(HttpStatus.OK).body(user);
 90: 		}
 91: 		return ResponseEntity.status(HttpStatus.BAD_REQUEST).body("Error: User not found with user " + username);
 92: 	}
 93: }
```

### Runtime Flow & "Future-Me" Gotchas
1. **Shared Mutable Instance Fields (Lines 25–26, 40, 75)**: `UserController` is a singleton bean with mutable `private String email;` and `phoneno` fields—not thread-safe (and `@Email` on field `email` is never validated).
2. **Inverted Duplicate Check (Line 41)**: `!userService.userExistOrNot(user)` was meant to block duplicates, *but* `userExistOrNot` always returns `true` (Chapter 6/8), so `!true == false`. Consequently, duplicate emails bypass this check and hit MySQL's `UNIQUE` constraint (`500`).
3. **Password Hash Returned (Line 53)**: `register()` returns the raw `User` entity, exposing the BCrypt hash in the JSON response.
4. **Login Returns HTTP `201 CREATED` + Plain Text JWT (Line 65)**: Not JSON (`{"token": ...}`), just the raw compact JWT string with status `201`.

---

## 9.2 `PasswordResetController.java` (`/api/v1/user`)

### Why This Exists
Exposes public endpoints for initiating password recovery and submitting a reset token + new password.

### Exact File Content
```java
 1: package com.api.controller;
 2: // ... imports (lines 3–15)
 17: @RestController
 18: @RequestMapping("/api/v1/user")
 19: @Validated
 20: public class PasswordResetController {
 21: 
 22:     private final PasswordResetService passwordResetService;
 23: 
 24:     public PasswordResetController(PasswordResetService passwordResetService) {
 25:         this.passwordResetService = passwordResetService;
 26:     }
 27: 
 28:     @PostMapping("/forgot-password")
 29:     public ResponseEntity<String> forgotPassword(@Valid @RequestBody ForgotPasswordRequest request) {
 30:         passwordResetService.processForgotPassword(request.getEmail());
 31:         return ResponseEntity.ok("Password reset link has been sent to your email.");
 32:     }
 33: 
 34:     @PostMapping("/reset-password")
 35:     public ResponseEntity<String> resetPassword(@Valid @RequestBody ResetPasswordRequest request) {
 36:         passwordResetService.resetPassword(request.getToken(), request.getNewPassword());
 37:         return ResponseEntity.ok("Password has been reset successfully.");
 38:     }
 39: }
```
- **Lines 28–38**: Both routes are whitelisted in `SecurityConfig` (`permitAll()`), validate DTOs via `@Valid`, and delegate cleanly to `PasswordResetService`.

---

## 9.3 `CarController.java` (`/api/v1/cars`)

### Why This Exists
Provides driver/admin endpoints to register cars, query all cars (`ADMIN`), query cars by owner username, update car details, and delete a car owned by a driver.

### Exact File Content
```java
 1: package com.api.controller;
 2: // ... imports (lines 3–22)
 24: @RestController
 25: @RequestMapping("/api/v1/cars")
 26: public class CarController {
 27: 
 28: 	@Autowired private CarService carService;
 31: 	private Logger log = LoggerFactory.getLogger(CarController.class);
 33: 	@PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
 34: 	@PostMapping("/add")
 35: 	public ResponseEntity<Car> addCars(@RequestBody CarDTO cardto) {
 37: 		Car car1 = carService.addCar(cardto);
 38: 		if (car1 != null) { return ResponseEntity.status(HttpStatus.CREATED).body(car1); }
 41: 		throw new NullPointerException("Car is not added internal serverl error. !!!");
 42: 	}
 44: 	@PreAuthorize("hasAnyRole('ADMIN')")
 45: 	@GetMapping("/getAll")
 46: 	public ResponseEntity<List<CarDTO>> getAllCars() {
 49: 		List<CarDTO> listofcars = carService.getAll();
 50: 		if (!listofcars.isEmpty()) { return ResponseEntity.status(HttpStatus.CREATED).body(listofcars); }
 53: 		throw new NotFoundException("No cars found");
 54: 	}
 56: 	@PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
 57: 	@GetMapping("/getbyownername")
 58: 	public ResponseEntity<List<Car>> getByOwnerName(@RequestParam(value = "name", required = true) String name) {
 61: 		List<Car> listofcars = carService.getALLByOwner(name);
 62: 		if (!listofcars.isEmpty()) { return ResponseEntity.status(HttpStatus.CREATED).body(listofcars); }
 65: 		throw new NotFoundException("No cars found with owner name: " + name);
 66: 	}
 68: 	@PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
 69: 	@PutMapping("/update")
 70: 	public ResponseEntity<Car> updateCars(@RequestBody CarDTO cardto,
 71: 			@RequestParam(value = "cid", required = true) long cid) {
 73: 		Car car1 = carService.updateCar(cid, cardto);
 74: 		if (car1 != null) { return ResponseEntity.status(HttpStatus.CREATED).body(car1); }
 77: 		throw new NullPointerException("Car is not updated internal serverl error. !!!");
 78: 	}
 80: 	@PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
 81: 	@PostMapping("/deletebyownername")
 82: 	public ResponseEntity<String> deleteCar(
 83: 			@RequestParam(value = "cid", required = true) long cid,
 84: 			@RequestParam(value = "name", required = true) String name) {
 87: 		carService.deleteCarByOwner(name, cid);
 88: 		return ResponseEntity.status(HttpStatus.OK).body("Car with id: " + cid + " has deleted successfully.");
 90: 	}
 91: }
```
- **Gotchas**:
  - `GET /getAll` and `GET /getbyownername` return `HttpStatus.CREATED` (`201`) instead of `200 OK`.
  - Deletion uses `@PostMapping("/deletebyownername")` rather than HTTP `DELETE`.
  - No ownership verification against the authenticated JWT principal—any `DRIVER` can pass another user's `name` or `owner_id`.

---

## 9.4 `TripController.java` (`/api/v1/trip`)

### Why This Exists
Exposes trip publishing, paginated search, route/date filtering, driver-based queries, and admin/driver-scoped updates and deletes.

### Exact File Content
```java
  1: package com.api.controller;
  2: // ... imports (lines 3–33)
 35: @RestController
 36: @RequestMapping("/api/v1/trip")
 37: public class TripController {
 39: 	@Autowired private TripService tripService;
 42: 	private Logger log = LoggerFactory.getLogger(TripController.class);
 44: 	@GetMapping("/search")
 45: 	public ResponseEntity<Page<TripDTO>> search(
 46: 			@RequestParam(value = "page", defaultValue = "1") int page,
 47: 			@RequestParam(value = "size", defaultValue = "1") int size,
 48: 			@RequestParam(value = "sortBy", defaultValue = "id") String sortBy,
 49: 			@RequestParam(value = "direction", defaultValue = "asc") String direction) {
 51: 		Page<TripDTO> trips = tripService.getALL(size, page, sortBy, direction);
 52: 		return ResponseEntity.status(HttpStatus.OK).body(trips);
 53: 	}
 55: 	@PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
 56: 	@PostMapping("/add")
 57: 	public ResponseEntity<TripDTO> addTrip(@RequestBody TripDTO dto) {
 60: 		TripDTO dto2 = tripService.addTrip(dto);
 62: 		if (dto2 != null) { return ResponseEntity.status(HttpStatus.CREATED).body(dto2); }
 65: 		throw new NullPointerException("Trip Not Added Object is null. " + "Please enter information properly" + dto);
 66: 	}
 68: 	@PreAuthorize("hasAnyRole('PASSENGER','DRIVER','ADMIN')")
 69: 	@GetMapping("/getall")
 70: 	public ResponseEntity<List<TripDTO>> getAllTrips() {
 72: 		List<TripDTO> trips = tripService.getALL();
 73: 		if (!trips.isEmpty()) { return ResponseEntity.status(HttpStatus.OK).body(trips); }
 76: 		throw new NotFoundException("No Trips found in database. | " + "please retry again after 5 minutes");
 77: 	}
 79: 	@PreAuthorize("hasAnyRole('PASSENGER','DRIVER','ADMIN')")
 80: 	@GetMapping("/getSD")
 81: 	public ResponseEntity<List<TripDTO>> getTripBySourceAndDestination(
 82: 			@RequestParam(value = "source", required = true) String source,
 83: 			@RequestParam(value = "dest", required = true) String dest) {
 85: 		List<TripDTO> trips = tripService.GetBySourceAndDestination(source, dest);
 86: 		if (!trips.isEmpty()) { return ResponseEntity.status(HttpStatus.OK).body(trips); }
 89: 		throw new NotFoundException("No Trips found in database with source: " + source + " Destination: " + dest + " | " + "Please enter available source and destination");
 91: 	}
 93: 	@PreAuthorize("hasAnyRole('PASSENGER','DRIVER','ADMIN')")
 94: 	@GetMapping("/sourceAndDestDate")
 95: 	public ResponseEntity<List<TripDTO>> getBySourceAndDestOrDate(@RequestParam(required = false) String source,
 96: 			@RequestParam(required = false) String dest,
 97: 			@RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) String date) {
 99: 		List<TripDTO> trips1 = tripService.GetBySourceAndDestOrDate(source, dest, date);
100: 		if (trips1.isEmpty()) { throw new NotFoundException("Not Found Trip"); }
103: 		return ResponseEntity.status(HttpStatus.OK).body(trips1);
105: 	}
107: 	@PreAuthorize("hasAnyRole('ADMIN')")
108: 	@PutMapping("/update")
109: 	public ResponseEntity<TripDTO> updateTrip(@RequestParam(value = "tid", required = true) long tid,
110: 			@RequestBody TripDTO dto) {
113: 		TripDTO dto2 = tripService.updateTrip(tid, dto);
115: 		if (dto2 != null) { return ResponseEntity.status(HttpStatus.OK).body(dto2); }
118: 		throw new NullPointerException("Trip Not Added Object is null. " + "Please enter information properly" + dto2);
119: 	}
121: 	@PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
122: 	@PutMapping("/updateowntrip")
123: 	public ResponseEntity<TripDTO> updateOwnTrip(@RequestParam(value = "tid", required = true) long tid,
124: 			@RequestParam(value = "driverid", required = true) long driverid, @RequestBody TripDTO dto) {
127: 		TripDTO dto2 = tripService.updateOwnTrip(tid, driverid, dto);
129: 		if (dto2 != null) { return ResponseEntity.status(HttpStatus.OK).body(dto2); }
132: 		throw new NullPointerException("Trip Not Added Object is null. " + "Please enter information properly" + dto2);
133: 	}
135: 	@PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
136: 	@GetMapping("/getByDriverName")
137: 	public ResponseEntity<List<TripDTO>> getByDriverName(@RequestParam(value = "drivername", required = true) String drivername) {
140: 		List<TripDTO> listoftrips = tripService.getByDriverName(drivername);
141: 		if (!listoftrips.isEmpty()) { return ResponseEntity.ok(listoftrips); }
144: 		throw new NotFoundException("Driver with name: " + drivername + ". Not Found Trips. !!!");
145: 	}
147: 	@PreAuthorize("hasAnyRole('ADMIN')")
148: 	@PostMapping("/deletetrip")
149: 	public ResponseEntity<String> deleteTrips(@RequestParam(value = "tripid") long tripid) {
151: 		if (tripService.deleteTrip(tripid)) { return ResponseEntity.status(HttpStatus.OK).body("Trip Deleted Successfully.!!!"); }
154: 		return ResponseEntity.status(HttpStatus.OK).body("Trips Can't be delete because trip has book someone.!!!");
156: 	}
158: 	@PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
159: 	@PostMapping("/deleteowntrip")
160: 	public ResponseEntity<String> deleteOwnTrips(@RequestParam(value = "tripid") long tripid,
161: 			@RequestParam(value = "driverid") long driverid) {
163: 		if (tripService.deleteOwnTrip(driverid, tripid)) { return ResponseEntity.status(HttpStatus.OK).body("Trips Deleted Successfully.!!!"); }
166: 		return ResponseEntity.status(HttpStatus.OK).body("Trips Can't be delete becaus trip has book someone.!!!");
167: 	}
169: 	@PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
170: 	@GetMapping("/tripbydriverid")
171: 	public ResponseEntity<Page<Trip>> getByDriverId(@RequestParam("driverId") long driverId,
172: 			@RequestParam(value = "page", defaultValue = "1") int page,
173: 			@RequestParam(value = "size", defaultValue = "1") int size,
174: 			@RequestParam(value = "sortBy", defaultValue = "start_date_time") String sortBy,
175: 			@RequestParam(value = "direction", defaultValue = "asc") String direction) {
177: 		Page<Trip> pages = tripService.getByDriverId(driverId, page, size, sortBy, direction);
178: 		if (pages.isEmpty()) { throw new NotFoundException("Trips not found for driver with id: " + driverId); }
181: 		return ResponseEntity.status(HttpStatus.OK).body(pages);
182: 	}
183: }
```
- **Gotchas**:
  - `GET /search` has no `@PreAuthorize` annotation, yet still requires JWT authentication due to `.anyRequest().authenticated()` in `SecurityConfig`.
  - Lines 59 & 61 use `System.out.println` alongside SLF4J `log.info`, and lines 112 & 126 call `log.info("Trip DTO", dto)` without `{}` placeholder so `dto` is never printed.

---

## 9.5 `BookingController.java` (`/api/v1/bookings`)

### Why This Exists
Manages seat reservations, booking listings by passenger or globally, and booking cancellations with email triggers.

### Exact File Content
```java
  1: package com.api.controller;
  2: // ... imports (lines 3–31)
 33: @RestController
 34: @RequestMapping("api/v1/bookings")
 35: public class BookingController {
 37: 	@Autowired private BookingService service;
 40: 	@Autowired private UserService userService;
 43: 	@Autowired private MailService mailService;
 46: 	private Logger log = LoggerFactory.getLogger(BookingController.class);
 48: 	@PreAuthorize("hasAnyRole('PASSENGER','ADMIN')")
 49: 	@PostMapping("/add")
 50: 	public ResponseEntity<Booking> addBookings(@RequestBody BookDTO dto) throws MessagingException {
 52: 		Booking book = service.addBooking(dto);
 54: 		if (book != null) { return ResponseEntity.status(HttpStatus.CREATED).body(book); }
 57: 		throw new BookingCreationException("The Booking is not added because of internal severm error.");
 58: 	}
 60: 	@PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
 61: 	@GetMapping("/getall")
 62: 	public ResponseEntity<List<Booking>> getAllBookings() {
 64: 		List<Booking> listofbookings = service.getAll();
 65: 		if (!listofbookings.isEmpty()) { return ResponseEntity.status(HttpStatus.OK).body(listofbookings); }
 68: 		throw new NotFoundException("The Booking is not added because of internal severm error.");
 69: 	}
 71: 	@PreAuthorize("hasAnyRole('PASSENGER','DRIVER','ADMIN')")
 72: 	@GetMapping("/getbypassengername")
 73: 	public ResponseEntity<List<Booking>> getBookingByPassengerName(
 74: 			@RequestParam(value = "name", required = true) String name) {
 76: 		var user = userService.UserByUsername(name.toLowerCase());
 78: 		if (user == null) { throw new NotFoundException("Booking not foud with name: " + name + " The given name that user is not found in database."); }
 83: 		List<Booking> listofbooking = service.getBookingByPassengerName(user.id());
 85: 		if (listofbooking == null) { throw new NotFoundException("Booking not foud with name: " + name + " The given name that user is not found in database."); }
 89: 		return ResponseEntity.status(HttpStatus.OK).body(listofbooking);
 90: 	}
 92: 	@PreAuthorize("hasAnyRole('PASSENGER','ADMIN')")
 93: 	@PostMapping("/cancel")
 94: 	public ResponseEntity<String> cancelBooking(@RequestParam long bookid) throws MessagingException {
 96: 		if (service.cancelBooking(bookid)) {
 97: 			var booking = service.getOne(bookid).get();
 98: 			mailService.sendBookingCancellationToPassengerEmail(booking);
 99: 			mailService.sendBookingCancellationToPassengerEmail(booking);
100: 			return ResponseEntity.status(HttpStatus.OK)
101: 					.body("Booking is cancel successfully. Refund will be get in 24 hours.");
102: 		}
103: 		throw new BookingCanceletionException("Booking is not cancel due to some issue. Please try again");
104: 	}
106: }
```
- **CRITICAL BUG (Lines 98–99)**: `cancelBooking` calls `mailService.sendBookingCancellationToPassengerEmail(booking)` **twice** and never calls `sendBookingCancellationToDriverEmail(booking)`!

---

## 9.6 `PaymentController.java` (`/api/v1/payment`)

### Why This Exists
Records payment transactions and provides filtered views by trip, booking, driver, or all payments.

```java
  1: package com.api.controller;
  2: // ... imports (lines 3–25)
 27: @RestController
 28: @RequestMapping("api/v1/payment")
 29: public class PaymentController {
 31: 	@Autowired private PaymentService paymentService;
 34: 	@Autowired private MailService mailService;
 37: 	@Autowired private PaymentMapper paymentMapper;
 40: 	private Logger log = LoggerFactory.getLogger(PaymentController.class);
 42: 	@PreAuthorize("hasAnyRole('PASSENGER','ADMIN')")
 43: 	@PostMapping("/add")
 44: 	public ResponseEntity<PaymentDTO> addPayment(@RequestBody PaymentDTO paymentDTO) throws MessagingException {
 47: 		PaymentDTO payment = paymentService.addPayment(paymentDTO);
 48: 		if(payment != null) {
 49: 			/* mailService.sendPaymentReceiptToPassengerEmail(payment); */
 50: 			return ResponseEntity.ok(payment);
 51: 		}
 52: 		throw new NotFoundException("Failed to add payment with the provided details.");
 53: 	}
 55: 	@PreAuthorize("hasAnyRole('ADMIN')")
 56: 	@GetMapping("/getAll")
 57: 	public ResponseEntity<List<PaymentDTO>> getAllPayments(){
 59: 		List<PaymentDTO> paydto = paymentService.getAllPayment();
 60: 		if(paydto != null) { return ResponseEntity.status(HttpStatus.OK).body(paydto); }
 63: 		throw new NotFoundException("No payment found for the given trip ID.");
 64: 	}
 67: 	@PreAuthorize("hasAnyRole('PASSENGER','DRIVER','ADMIN')")
 68:     @GetMapping("/byTripId")
 69: 	public ResponseEntity<List<PaymentDTO>> getByTripId(@RequestParam(value = "tripid", required = true) int tripid) {
 73: 		List<PaymentDTO> payment = paymentService.getByTripId(tripid);
 74: 		if (payment != null) { return ResponseEntity.ok(payment); }
 78: 		throw new NotFoundException("No payment found for the given trip ID.");
 79: 	}
 81: 	@PreAuthorize("hasAnyRole('PASSENGER','DRIVER','ADMIN')")
 82:     @GetMapping("/byBookId")
 83: 	public ResponseEntity<List<PaymentDTO>> getByBookId(@RequestParam(value = "bookid", required = true) long bookid) {
 87: 		List<PaymentDTO> payment = paymentService.getByBookingId(bookid);
 88: 		if (payment != null) { return ResponseEntity.ok(payment); }
 92: 		throw new NotFoundException("No payment found for the given book ID.");
 93: 	}
 95: 	@PreAuthorize("hasAnyRole('DRIVER','ADMIN')")
 96: 	@GetMapping("/byDriver")
 97: 	public ResponseEntity<List<PaymentDTO>> getByDriver(@RequestParam long driverId){
 99: 		List<PaymentDTO> payment = paymentService.getPaymentForDriver(driverId);
101: 		if(payment.isEmpty()) { throw new NotFoundException("Not found Payment for driver:"); }
104: 		return ResponseEntity.status(HttpStatus.OK).body(payment);
105: 	}
106: }
```
- **Line 49**: Receipt email call is commented out because `sendPaymentReceiptToPassengerEmail` expects a `Payment` entity (not `PaymentDTO`).

---

## 9.7 `ReviewController.java` (`/api/v1/reviews`)

### Why This Exists
Manages creating reviews, querying reviews per trip or globally (`ADMIN`), and deleting reviews globally or by reviewer ID.

```java
 1: package com.api.controller;
 2: // ... imports (lines 3–22)
24: @RestController
25: @RequestMapping("/api/v1/reviews")
26: public class ReviewController {
28: 	@Autowired private ReviewService reviewService;
31: 	private Logger log = LoggerFactory.getLogger(ReviewController.class);
33: 	@Autowired private ObjectValidator<Review> validator; // unused in controller
36: 	@PreAuthorize("hasRole('ADMIN')")
37: 	@GetMapping("/getAll")
38: 	public ResponseEntity<List<Review>> getAllReviews(){
40: 		List<Review> listofreviews = reviewService.getAll();
41: 		if(!listofreviews.isEmpty()) { return ResponseEntity.status(HttpStatus.OK).body(listofreviews); }
44: 		throw new NotFoundException("Reviews: Not found");
45: 	}
47: 	@PreAuthorize("hasAnyRole('PASSENGER','ADMIN')")
48: 	@PostMapping("/add")
49: 	public ResponseEntity<Review> addReviews(@RequestBody ReviewDTO review){
52: 		Review reviews2 = reviewService.addReviews(review);
53: 		if(reviews2 != null) { return ResponseEntity.status(HttpStatus.CREATED).body(reviews2); }
56: 		throw new NullPointerException("Review Not Added. !!!");
57: 	}
59: 	@PreAuthorize("hasAnyRole('PASSENGER','DRIVER','ADMIN')")
60: 	@GetMapping("/getByTripId")
61: 	public ResponseEntity<List<Review>> getByTripId(@RequestParam(value="tripid", required = true) int tripId) {
65: 		List<Review> listofreviews = reviewService.getByTripId(tripId);
66: 		if(!listofreviews.isEmpty()) { return ResponseEntity.status(HttpStatus.OK).body(listofreviews); }
69: 		throw new NotFoundException("Reviews: Not found for trip id: " + tripId);
70: 	}
72: 	@PreAuthorize("hasAnyRole('ADMIN')")
73: 	@PostMapping("/deleteReview")
74: 	public ResponseEntity<String> deleteReview(@RequestParam("reviewId") long reviewId){
76: 		reviewService.deleteReview(reviewId);
77: 		return ResponseEntity.status(HttpStatus.OK).body("Review Deleted Successfully.!!!");
78: 	}
80: 	@PreAuthorize("hasAnyRole('PASSENGER','ADMIN')")
81: 	@PostMapping("/deleteOwnReview")
82: 	public ResponseEntity<String> deleteOwnReview(@RequestParam("reviewId") long reviewId,
83: 			@RequestParam("userId") long userId){
87: 		reviewService.deleteOwnReview(reviewId, userId);
88: 		return ResponseEntity.status(HttpStatus.OK).body("Review Deleted Successfully.!!!");
89: 	}
90: }
```

---

## 9.8 `CacheController.java` (`/api/v1/cache`)

### Why This Exists
Diagnostic endpoint allowing authenticated callers to inspect raw contents of any Spring cache (`cars`, `trips`, `users`, `bookings`, `payments`, `reviews`).
```java
 1: package com.api.controller;
 2: // ... imports (lines 3–9)
11: @RestController
12: @RequestMapping("/api/v1/cache")
13: public class CacheController {
15: 	private CacheInspector cacheinspector;
17: 	public CacheController(CacheInspector cacheinspector) { this.cacheinspector = cacheinspector; }
21: 	@GetMapping("/{cache}")
22: 	public ResponseEntity<String> getCacheData(@PathVariable(value = "cache") String cache) {
23: 		return ResponseEntity.ok(cacheinspector.printCacheContent(cache));
24: 	}
25: }
```
- **Security Gotcha**: Missing `@PreAuthorize("hasRole('ADMIN')")`—any authenticated `PASSENGER` or `DRIVER` can inspect cached objects (including `User` entities cached by `addUser`, which contain BCrypt password hashes!).

---

## 9.9 `AdminController.java` (`/api/v1/admin`)

### Why This Exists
Protected behind `.requestMatchers("/api/v1/admin/**").hasRole("ADMIN")` in `SecurityConfig`. Provides `/getAllUsers` JSON listing plus `/email-test-dashboard`, an HTML Thymeleaf dashboard that parses Surefire XML test reports from `target/surefire-reports/TEST-*.xml`.

### Key Code & Line-by-Line Breakdown
```java
  1: package com.api.controller;
  2: // ... imports (lines 3–31)
 33: @RestController
 34: @RequestMapping("api/v1/admin")
 35: public class AdminController {
 37: 	@Autowired private UserService userService;
 40: 	private Logger logger = LoggerFactory.getLogger(AdminController.class);
 42: 	@GetMapping("/getAllUsers")
 43: 	public ResponseEntity<List<?>> getUsers() {
 45: 		List<UserDTO> users = userService.getAllUsers();
 46: 		if (!users.isEmpty()) { return ResponseEntity.status(HttpStatus.OK).body(users); }
 49: 		throw new UsernameNotFoundException("No users found in database.");
 50: 	}
 52: 	@GetMapping("/email-test-dashboard")
 53: 	public ModelAndView emailTestDashboard() {
 54: 		ModelAndView mav = new ModelAndView("email-test-dashboard");
 56: 		List<Map<String, Object>> testCases = new ArrayList<>();
 57: 		int totalTests = 0, totalFailures = 0, totalErrors = 0, totalSkipped = 0;
 63: 		File reportDir = new File(System.getProperty("user.dir") + "/target/surefire-reports");
 64: 		if (reportDir.exists() && reportDir.isDirectory()) {
 65: 			File[] files = reportDir.listFiles((dir, name) -> name.endsWith(".xml") && name.startsWith("TEST-"));
 67: 			if (files != null) {
 68: 				for (File file : files) {
 69: 					try {
 70: 						DocumentBuilderFactory dbFactory = DocumentBuilderFactory.newInstance();
 71: 						DocumentBuilder dBuilder = dbFactory.newDocumentBuilder();
 72: 						Document doc = dBuilder.parse(file);
 73: 						doc.getDocumentElement().normalize();
 75: 						Element testSuite = doc.getDocumentElement();
 76: 						totalTests += Integer.parseInt(testSuite.getAttribute("tests"));
 77: 						totalFailures += Integer.parseInt(testSuite.getAttribute("failures"));
 78: 						totalErrors += Integer.parseInt(testSuite.getAttribute("errors"));
 79: 						if (testSuite.hasAttribute("skipped")) {
 80: 							totalSkipped += Integer.parseInt(testSuite.getAttribute("skipped"));
 81: 						}
 84: 						NodeList nList = doc.getElementsByTagName("testcase");
 85: 						for (int i = 0; i < nList.getLength(); i++) {
 86: 							Node nNode = nList.item(i);
 87: 							if (nNode.getNodeType() == Node.ELEMENT_NODE) {
 88: 								Element eElement = (Element) nNode;
 89: 								String testName = eElement.getAttribute("name");
 90: 								String className = eElement.getAttribute("classname");
 93: 								String status = "success";
 94: 								String badgeType = className.contains("Integration") ? "Integration" : "Unit";
 98: 								List<String> details = new ArrayList<>();
 99: 								details.add("Class: " + className);
101: 								NodeList failureList = eElement.getElementsByTagName("failure");
102: 								NodeList errorList = eElement.getElementsByTagName("error");
104: 								if (failureList.getLength() > 0) {
105: 									status = "warning";
107: 									details.add("❌ Failure: " + failureList.item(0).getTextContent().trim().split("\n")[0]);
111: 								} else if (errorList.getLength() > 0) {
112: 									status = "error";
113: 									details.add("❌ Error: " + errorList.item(0).getTextContent().trim().split("\n")[0]);
114: 								} else {
115: 									details.add("✅ Test Passed");
116: 								}
118: 								testCases.add(createTestCase(formatTestName(testName), badgeType, status,
119: 										"Test method in " + className.substring(className.lastIndexOf('.') + 1), details));
120: 							}
121: 						}
124: 					} catch (Exception e) { e.printStackTrace(); }
128: 				}
129: 			}
130: 		} else {
132: 			mav.addObject("error", "No test reports found in target/surefire-reports. Please run 'mvn test' first.");
133: 		}
138: 		mav.addObject("totalEmailTypes", 8);
139: 		mav.addObject("totalUnitTests", totalTests);
140: 		mav.addObject("totalIntegrationTests", 0);
142: 		mav.addObject("totalBugs", totalFailures + totalErrors);
144: 		mav.addObject("testCases", testCases);
145: 		return mav;
146: 	}
148: 	private String formatTestName(String camelCase) { ... } // lines 148–157
159: 	private Map<String, Object> createTestCase(...) { ... } // lines 159–168
170: }
```
- **Lines 53–54**: Even though `AdminController` is annotated `@RestController`, returning `ModelAndView` bypasses Jackson JSON serialization and instructs Spring MVC's `ThymeleafViewResolver` to render `src/main/resources/templates/email-test-dashboard.html`.
- **Lines 63–133**: Parses Maven Surefire XML files using JDK's `DocumentBuilderFactory`.

---

## 9.10 OpenAPI 3.0.0 Specifications: `chalooAPIs.yml` & `chalooAPIs.json`

### Why This Exists
`chalooAPIs.yml` (892 lines, YAML) and `chalooAPIs.json` (1,264 lines, JSON) are exported API client collections (e.g., from Apidog/Swagger) targeting `http://localhost:8085`, documenting request bodies, query parameters, bearer auth headers, and example payloads for every endpoint.

### Complete Endpoint Inventory & Code Drift Audit
Every path defined in `chalooAPIs.yml` / `chalooAPIs.json` compared against the actual Java controllers:

| Path in OpenAPI Spec | HTTP | Spec Tag | Implemented in Controller? | Notes / Drift |
| :--- | :--- | :--- | :--- | :--- |
| `/api/v1/user/register` | POST | User | `UserController.register` | Spec uses integer `phone`; Entity expects `String`. Spec correctly shows `role: "ROLE_PASSENGER"`. |
| `/api/v1/user/login` | POST | User | `UserController.login` | Matches `LoginUserDTO(username, password)`. |
| `/api/v1/user/forgot-password` | POST | User | `PasswordResetController` | Matches `ForgotPasswordRequest`. |
| `/api/v1/user/reset-password` | POST | User | `PasswordResetController` | Matches `ResetPasswordRequest`. |
| `/api/v1/user/getByUsername` | GET | User | `UserController` | Also `getByEmail` exists in controller (missing from spec). |
| `/api/v1/admin/getAllUsers` | GET | Admin | `AdminController` | Matches. |
| `/api/v1/admin/email-test-dashboard` | GET | Admin | `AdminController` | Matches (returns HTML). |
| `/api/v1/bookings/getall` | GET | Admin | `BookingController` | Matches (`DRIVER`, `ADMIN`). |
| `/api/v1/reviews/getAll` | GET | Admin | `ReviewController` | Matches. |
| `/api/v1/payment/getAll` | GET | Admin | `PaymentController` | Matches. |
| `/api/v1/cache/cars` | GET | Admin | `CacheController` (`/api/v1/cache/{cache}`) | Works for any cache name. |
| `/api/v1/cars/getAll` | GET | Admin | `CarController` | Returns `201 CREATED`. |
| `/api/v1/cars/add` | POST | Driver | `CarController` | Matches `CarDTO`. |
| `/api/v1/cars/getbyownername` | GET | Driver | `CarController` | Matches (`?name=...`). |
| `/api/v1/cars/deletebyownername` | POST | Driver | `CarController` | Matches (`?cid=...&name=...`). |
| `/api/v1/cars/update` | PUT | Admin | `CarController` | Matches (`?cid=...`). |
| `/api/v1/cars/updateowncar` | PUT | Driver | **MISSING in `CarController`!** | Spec defines `/api/v1/cars/updateowncar`, which returns `404` because `CarController` never implemented it. |
| `/api/v1/trip/add` | POST | Driver | `TripController` | Matches `TripDTO`. |
| `/api/v1/trip/getall` | GET | Passenger | `TripController` | Filters trips within last 2 days+. |
| `/api/v1/trip/getSD` | GET | Passenger | `TripController` | Fails at runtime due to `@Modifying` on `SELECT` in `TripRepository`. |
| `/api/v1/trip/sourceAndDestDate` | GET | Passenger | `TripController` | Fails at runtime due to `@Modifying` on `SELECT`. |
| `/api/v1/trip/update` | PUT | Admin | `TripController` | Matches. |
| `/api/v1/trip/updateowntrip` | PUT | Driver | `TripController` | Fails at runtime (`findByDriverId` has `@Modifying`). |
| `/api/v1/trip/getByDriverName` | GET | Driver | `TripController` | Fails at runtime (`findByDriverId` has `@Modifying`). |
| `/api/v1/trip/deletetrip` | POST | Admin | `TripController` | Matches. |
| `/api/v1/trip/deleteowntrip` | POST | Driver | `TripController` | Matches. |
| `/api/v1/trip/search` | GET | *(Not in spec)* | `TripController` | Exists in code, omitted from OpenAPI specs. |
| `/api/v1/trip/tripbydriverid` | GET | *(Not in spec)* | `TripController` | Exists in code, omitted from OpenAPI specs. |
| `/api/v1/bookings/add` | POST | Passenger | `BookingController` | Spec example uses `status: "CONFIRMED"`, while `cancelBooking` checks `"CONFIRM"`. |
| `/api/v1/bookings/getbypassengername` | GET | Passenger | `BookingController` | Matches. |
| `/api/v1/bookings/cancel` | POST | Passenger | `BookingController` | Matches (`?bookid=...`). |
| `/api/v1/payment/add` | POST | Passenger | `PaymentController` | Fails at runtime due to `#result.id` SpEL bug on `PaymentDTO`. |
| `/api/v1/payment/byTripId` | GET | Passenger | `PaymentController` | Matches. |
| `/api/v1/payment/byBookId` | GET | Passenger | `PaymentController` | Matches. |
| `/api/v1/payment/byDriver` | GET | Driver | `PaymentController` | Matches. |
| `/api/v1/reviews/add` | POST | Passenger | `ReviewController` | Matches `ReviewDTO`. |
| `/api/v1/reviews/getByTripId` | GET | Driver | `ReviewController` | Matches. |
| `/api/v1/reviews/deleteReview` | POST | Admin | `ReviewController` | Matches. |
| `/api/v1/reviews/deleteOwnReview` | POST | Passenger | `ReviewController` | Matches. |
