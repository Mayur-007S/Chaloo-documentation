# Chapter 8: Authentication & Business Service Layer

This chapter documents every authentication service (`com.api.authservice.impl`) and every business service interface and implementation (`com.api.service` & `com.api.service.impl`). This layer enforces validation, orchestrates transactions, manages Spring Cache annotations, and bridges controllers to repositories and email notifications.

---

## 8.1 Authentication Services (`com.api.authservice.impl`)

### 8.1.1 `JwtService.java`
**Why This Exists:** Generates HMAC-SHA256 signed JWT tokens valid for 6 months upon login, extracts the `sub` (username) claim, and validates token signature + expiration on every protected API call via `JwtFilter`.

```java
  1: package com.api.authservice.impl;
  2: 
  3: import java.nio.charset.StandardCharsets;
  4: import java.security.NoSuchAlgorithmException;
  5: import java.time.LocalDateTime;
  6: import java.time.ZoneId;
  7: import java.util.Base64;
  8: import java.util.Date;
  9: import java.util.HashMap;
 10: import java.util.Map;
 11: import java.util.function.Function;
 12: import javax.crypto.KeyGenerator;
 13: import javax.crypto.SecretKey;
 14: 
 15: import org.slf4j.Logger;
 16: import org.slf4j.LoggerFactory;
 17: import org.springframework.security.core.userdetails.UserDetails;
 18: import org.springframework.stereotype.Service;
 19: 
 20: import com.api.controller.UserController;
 21: 
 22: import io.jsonwebtoken.Claims;
 23: import io.jsonwebtoken.Jwts;
 24: import io.jsonwebtoken.io.Decoder;
 25: import io.jsonwebtoken.io.Decoders;
 26: import io.jsonwebtoken.security.Keys;
 27: 
 28: @Service
 29: public class JwtService{
 30: 	
 31: 	private String secretKey = "";
 32: 	
 33: 	  private Logger logger = LoggerFactory.getLogger(JwtService.class);
 34: 	
 35: 	public JwtService() throws NoSuchAlgorithmException {
 36: 		
 37: 		KeyGenerator keyGenerator = KeyGenerator.getInstance("HmacSHA256");
 38: 		SecretKey key = keyGenerator.generateKey();
 39: 		secretKey = Base64.getEncoder().encodeToString(key.getEncoded());
 40: 	}
 41:     // lines 43–58: commented-out legacy generateToken using java.sql.Timestamp
 60: 	public String generateToken(String username) {
 61: 		logger.info("Generating token for user: " + username);
 62: 	    return Jwts.builder()
 63: 	        .subject(username)
 64: 	        .issuedAt(new Date())
 65: 	        .expiration(Date.from(
 66: 	            LocalDateTime.now()
 67: 	                .plusMonths(6)
 68: 	                .atZone(ZoneId.systemDefault())
 69: 	                .toInstant()
 70: 	        ))
 71: 	        .signWith(getKey(), Jwts.SIG.HS256)
 72: 	        .compact();
 73: 	}
 74:     // lines 76–80: commented-out Base64 Decoders.BASE64.decode(secretKey)
 82: 	private SecretKey getKey() {
 83: 	    return Keys.hmacShaKeyFor(secretKey.getBytes(StandardCharsets.UTF_8));
 84: 	}
 85: 
 86: 	public String extractUsername(String token) {
 87: 		return extractClaim(token, Claims::getSubject);
 88: 	}
 89: 
 90: 	private <T> T extractClaim(String token, Function<Claims, T> claimResolver) {
 91: 		final Claims claims = extractAllClaims(token);
 92: 		return claimResolver.apply(claims);
 93: 	}
 94:     // lines 95–102: commented-out parser without Bearer stripping
104: 	private Claims extractAllClaims(String token) {
105: 		logger.info("Inside  extract all  claims  method.");
106: 	    if (token.startsWith("Bearer ")) {
107 	        token = token.substring(7);
108: 	    }
109: 
110: 	    return Jwts.parser()
111: 	        .verifyWith(getKey())
112: 	        .build()
113: 	        .parseSignedClaims(token)
114: 	        .getPayload();
115: 	}
116: 
118: 	public boolean validateToken(String token, UserDetails userDetail) {
119: 		final String username = extractUsername(token);
120: 		return (username.equals(userDetail.getUsername()) && !isTokenExpired(token));
121: 	}
122: 
123: 	private boolean isTokenExpired(String token) {
124: 		return extractExpiration(token).before(new Date());
125: 	}
126: 
127: 	private Date extractExpiration(String token) {
128: 		return extractClaim(token, Claims::getExpiration);
129: 	}
130: }
```
- **Line-by-Line & Runtime Flow**:
  - **Lines 35–40**: Constructor invokes `KeyGenerator.getInstance("HmacSHA256")` and Base64-encodes the 256-bit key into `secretKey`.
  - **Lines 60–73**: Uses JJWT 0.12.5 fluent builder: sets `sub`, `iat`, `exp` (`now + 6 months`), signs with `Jwts.SIG.HS256`.
  - **Lines 82–84**: Converts `secretKey` UTF-8 bytes (44 bytes >= 32 bytes required for HS256) into an HMAC `SecretKey`.
  - **Lines 104–115**: Defensive `"Bearer "` strip + `Jwts.parser().verifyWith(getKey()).build().parseSignedClaims(token).getPayload()`.
- **"Future-Me" Gotchas**:
  - **Ephemeral Signing Key**: `JwtService` **ignores `jwt.secret` (`${JWT_SECRET}`)** from `application-*.properties` and generates a brand-new random key in its constructor! Restarting the app—or running >1 server instance behind a load balancer—invalidates all active 6-month tokens with `SignatureException`.

---

### 8.1.2 `MyUserDetailsService.java`
**Why This Exists:** Implements Spring Security's `UserDetailsService` so both `DaoAuthenticationProvider` (login) and `JwtFilter` (per-request auth) can load users by `username`.
```java
 1: package com.api.authservice.impl;
 2: // ... imports (lines 3–14)
 16: @Service
 17: public class MyUserDetailsService implements UserDetailsService {
 18: 
 19: 	@Autowired
 20: 	private UserRepository repository;
 21: 
 22: 	private Logger logger = LoggerFactory.getLogger(MyUserDetailsService.class);
 23: 
 24: 	@Override
 25: 	public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
 26: 		logger.info("Attempting to load user by username: " + username);
 27: 		User user = repository.findByUsername(username);
 28: 		if (user == null) {
 29: 			logger.info("User Not found : " + username);
 30: 			throw new UsernameNotFoundException("User not found");
 31: 		}
 32: 		logger.info("Exit loadUserByUsername with user: " + user.getUsername());
 33: 		return new UserPrinciple(user);
 34: 	}
 35: }
```
- **Lines 27–33**: Queries `users` via `findByUsername`, throws `UsernameNotFoundException` if `null`, and wraps the entity in `UserPrinciple`.

---

## 8.2 User & Password Reset Services

### 8.2.1 `UserService.java` (Interface)
```java
 1: package com.api.service;
 2: // ... imports (lines 3–8)
10: public interface UserService {
11: 	public List<UserDTO> getAllUsers();
12: 	public User addUser(User user);
13: 	public UserDTO UserByEmail(String email);
14: 	public UserDTO UserByUsername(String username);
15: 	public String verifyUser(LoginUserDTO user);
16: 	public UserDTO getOneUser(int uid);
17: 	public Optional<UserDTO> getOneUser(Long uid);
18: 	public Optional<UserDTO> userByPhoneNo(String phoneno);
19: 	public Boolean userExistOrNot(User user);
20: 	public String emailByPassword(String email);
21: }
```

### 8.2.2 `UserServiceImpl.java` (`com.api.authservice.impl`)
**Why This Exists:** Implements user registration, BCrypt/AuthenticationManager login verification + JWT issuance, user lookups with caching, and duplicate checking.
```java
  1: package com.api.authservice.impl;
  2: // ... imports (lines 3–19)
 21: @Service
 22: public class UserServiceImpl implements UserService {
 23: 
 24: 	private UserRepository userRepository;
 25: 	private AuthenticationManager authenticationManager;
 26: 	private ObjectValidator<User> userValidator;
 27: 	private ObjectValidator<LoginUserDTO> loginUserValidator;
 28: 	private JwtService jwtService;
 29: 	private UserMapper userMapper;
 30: 	private Logger logger;
 31: 	
 32: 	public UserServiceImpl(UserRepository userRepository, 
 33: 			AuthenticationManager authenticationManager,
 34: 			ObjectValidator<User> userValidator, 
 35: 			ObjectValidator<LoginUserDTO> loginUserValidator,
 36: 			JwtService jwtService, UserMapper userMapper) { ... } // lines 32–46
 48: 	@Override
 49: 	public List<UserDTO> getAllUsers() {
 50: 		logger.info("Inside getAllUsers method of UserServiceImpl");
 51: 		List<User> users = userRepository.findAll();
 52: 		return userMapper.userToUserDTO(users);
 53: 	}
 55: 	@SuppressWarnings("null")
 56: 	@Override
 57: 	@CachePut(value = "users", key = "#result.id")
 58: 	public User addUser(User user) {
 59: 		logger.info("Inside addUser method of UserServiceImpl");
 60: 		logger.info("Validating user details");
 61: 		userValidator.validate(user);
 62: 		return userRepository.save(user);
 63: 	}
 66: 	@Override
 67: 	public String verifyUser(LoginUserDTO user) {
 68: 		logger.info("Inside verifyUser method of UserServiceImpl");
 69: 		logger.info("Validating user details");
 70: 		loginUserValidator.validate(user);
 71: 		Authentication authentication = authenticationManager.authenticate(
 72: 				new UsernamePasswordAuthenticationToken(user.username(), user.password()));
 73: 		if (authentication.isAuthenticated()) {
 74: 			logger.info("User is authenticated");
 75: 			return jwtService.generateToken(user.username());
 76: 		}
 77: 		logger.info("Exit from verifyUser method of UserServiceImpl");
 78: 		return "Fail";
 79: 	}
 82: 	@Override
 83: 	@Cacheable(value = "users", key = "#email")
 84: 	public UserDTO UserByEmail(String email) {
 85: 		logger.info("Inside UserByEmail method of UserServiceImpl");
 86: 		var user = userRepository.findByEmail(email.toLowerCase());
 87: 		return userMapper.userToUserDTO(user);
 88: 	}
 90: 	@Override
 91: 	@Cacheable(value = "users", key = "#username")
 92: 	public UserDTO UserByUsername(String username) {
 93: 		logger.info("Inside UserByName method of UserServiceImpl");
 94: 		var user = userRepository.findByUsername(username.toLowerCase());
 95: 		return userMapper.userToUserDTO(user);
 96: 	}
 98: 	@Override
 99: 	@Cacheable(value = "users", key = "#uid")
100: 	public UserDTO getOneUser(int uid) {
101: 		logger.info("Inside UserById method of UserServiceImpl");
102: 		var user = userRepository.findById(uid);
103: 		return userMapper.userToUserDTO(user);
104: 	}
106: 	@Override
107: 	@Cacheable(value = "users", key = "#uid")
108: 	public Optional<UserDTO> getOneUser(Long uid) {
109: 		logger.info("Inside UserById method of UserServiceImpl");
110: 		var user = userRepository.findById(uid);
111: 		return Optional.of(userMapper.userToUserDTO(user.get()));
112: 	}
114: 	@Override
115: 	public Optional<UserDTO> userByPhoneNo(String phoneno) {
116: 		logger.info("Inside UserByPhone method of UserServiceImpl");
117: 		var user = userRepository.findByPhone(phoneno);
118: 		return Optional.of(userMapper.userToUserDTO(user.get()));
119: 	}
121: 	@Override
122: 	public Boolean userExistOrNot(User user) {
123: 		logger.info("Inside user exits or not method of UserServiceImpl");
124: 		Optional<List<User>> userlist = userRepository
125: 				.userExistOrNot(user.getUsername(), user.getEmail(), user.getPhone());
126: 		if(userlist.isPresent()) {
127: 			logger.info("result: true");
128: 			return true;
129: 		}
130: 		logger.info("result: false");
131: 		return false;
132: 	}
134: 	@Override
135: 	public String emailByPassword(String email) {
136: 		logger.info("Inside emailByPassword method of userServiceImpl.");
137: 		return userRepository.findPasswordByEmail(email);
138: 	}
139: }
```
- **"Future-Me" Gotchas**:
  1. **Cache Type Collision on `"users"`**: `addUser` caches `User` under `Long` key `#result.id`; `getOneUser(Long)` caches `Optional<UserDTO>` under `Long` key `#uid`; `getOneUser(int)` caches `UserDTO` under `Integer` key `#uid`. Calling `addUser` then `getOneUser(Long)` for the same ID causes a `ClassCastException`!
  2. **Lowercase Lookup Mismatch (Line 94)**: `UserByUsername` lowercases the input (`username.toLowerCase()`), whereas `addUser` saves `username` in original case and `MyUserDetailsService` searches case-sensitively.
  3. **`user.get()` Without Presence Check (Lines 111 & 118)**: Throws `NoSuchElementException` instead of `NotFoundException` if ID/phone doesn't exist.
  4. **`userExistOrNot` Always `true` (Line 126)**: Since Spring Data returns `Optional.of(emptyList)`, `userlist.isPresent()` is always `true` (never checking `!userlist.get().isEmpty()`).

---

### 8.2.3 `PasswordResetService.java` & `PasswordResetServiceImpl.java`
**Why This Exists:** Generates 1-hour UUID reset tokens, stores/updates them in `password_reset_tokens`, triggers `MailService.sendForgotPasswordEmail`, and resets BCrypt passwords upon token verification.

```java
// PasswordResetService.java (lines 1–7)
1: package com.api.service;
3: public interface PasswordResetService {
4:     void processForgotPassword(String email);
5:     void resetPassword(String token, String newPassword);
6: }
```

```java
// PasswordResetServiceImpl.java
  1: package com.api.service.impl;
  2: // ... imports (lines 3–20)
 22: @Service
 23: @Transactional
 24: public class PasswordResetServiceImpl implements PasswordResetService {
 25: 
 26:     private final UserRepository userRepository;
 27:     private final PasswordResetTokenRepository tokenRepository;
 28:     private final MailService mailService;
 29:     private final BCryptPasswordEncoder passwordEncoder;
 30:     private final Logger log = LoggerFactory.getLogger(PasswordResetServiceImpl.class);
 31: 
 33:     public PasswordResetServiceImpl(UserRepository userRepository, PasswordResetTokenRepository tokenRepository,
 34:             MailService mailService, BCryptPasswordEncoder passwordEncoder) { ... } // lines 33–39
 41:     @Override
 42:     public void processForgotPassword(String email) {
 43:         log.info("Processing forgot password for email: {}", email);
 44:         User user = userRepository.findByEmail(email);
 45:         if (user == null) {
 46:             log.warn("User not found with email: {}", email);
 47:             throw new RuntimeException("User not found with email: " + email);
 48:         }
 51:         String token = UUID.randomUUID().toString();
 52:         PasswordResetToken resetToken = tokenRepository.findByUser(user).orElse(new PasswordResetToken());
 54:         resetToken.setToken(token);
 55:         resetToken.setUser(user);
 56:         resetToken.setExpiryDate(LocalDateTime.now().plusHours(1));
 58:         tokenRepository.save(resetToken);
 59:         log.info("Saved reset token for user: {}", email);
 61:         try {
 62:             mailService.sendForgotPasswordEmail(email, token);
 63:         } catch (MessagingException e) {
 64:             log.error("Failed to send forgot password email to {}", email, e);
 65:             throw new RuntimeException("Error sending email. Please try again later.");
 66:         }
 67:     }
 69:     @Override
 70:     public void resetPassword(String token, String newPassword) {
 71:         if (token != null) token = token.trim();
 73:         log.info("Attempting to reset password with token: [{}]", token);
 75:         final String searchToken = token;
 76:         PasswordResetToken resetToken = tokenRepository.findByToken(searchToken)
 77:                 .orElseThrow(() -> {
 78:                     log.error("Token [{}] not found in database.", searchToken);
 79:                     return new RuntimeException("Invalid or expired token");
 80:                 });
 82:         if (resetToken.getExpiryDate().isBefore(LocalDateTime.now())) {
 83:             tokenRepository.delete(resetToken);
 84:             throw new RuntimeException("Token has expired");
 85:         }
 87:         User user = resetToken.getUser();
 88:         user.setPassword(passwordEncoder.encode(newPassword));
 89:         userRepository.save(user);
 92:         tokenRepository.delete(resetToken);
 93:     }
 94: }
```
- **Gotcha (Lines 82–85)**: Because the class is annotated `@Transactional`, throwing `RuntimeException("Token has expired")` rolls back `tokenRepository.delete(resetToken)`! The expired token therefore remains in `password_reset_tokens` until overwritten by a future request.

---

## 8.3 Vehicle & Trip Services

### 8.3.1 `CarService.java` & `CarServiceImpl.java`
**Why This Exists:** Manages vehicle creation, retrieval, updates, and owner-scoped deletion with `"cars"` cache maintenance.

```java
// CarService.java (lines 1–23)
 1: package com.api.service;
 9: public interface CarService {
11: 	Car addCar(CarDTO cardto);
13: 	List<CarDTO> getAll();
15: 	List<Car> getALLByOwner(String username);
17: 	Car updateCar(long cid,CarDTO car);
19: 	void deleteCarByOwner(String username, long cid);
21: 	Optional<Car> getOneCar(Long cid);
23: }
```

```java
// CarServiceImpl.java
  1: package com.api.service.impl;
  2: // ... imports (lines 3–26)
 28: @Service
 29: public class CarServiceImpl implements CarService {
 31: 	@Autowired private ObjectValidator<CarDTO> validator;
 34: 	@Autowired private CarRepository repository;
 37: 	@Autowired private UserService userService;
 40: 	@Autowired private UserMapper userMapper;
 42: 	@Autowired private CarMapper carMapper;
 44: 	private Logger log = LoggerFactory.getLogger(CarServiceImpl.class);
 46: 	@Transactional(rollbackFor = { NotFoundException.class })
 47: 	@Override
 48: 	public Car addCar(CarDTO cardto) {
 49: 		log.info("Inside add car method");
 50: 		validator.validate(cardto);
 51: 		Car car = new Car();
 52: 		car.setModel(cardto.model());
 53: 		car.setPlateNo(cardto.plateNo());
 54: 		car.setSeats(cardto.seats());
 55: 		var user = userService.getOneUser(cardto.owner_id());
 56: 		if (user == null) {
 57: 			throw new NotFoundException("Owner with id: " + cardto.owner_id()
 58: 					+ " not found. Please enter valide ownere id. !!!");
 59: 		}
 60: 		car.setOwner(userMapper.dtoTOuser(user.get()));
 62: 		return repository.save(car);
 63: 	}
 65: 	@Override
 66: 	public List<Car> getALLByOwner(String username) {
 67: 		log.info("Inside get all car method");
 68: 		var userdto = userService.UserByUsername(username);
 69: 		if (userdto == null) {
 70: 			throw new NotFoundException("No user found with owner name: " + username);
 71: 		}
 73: 		var car = repository.findByOwnerId(userdto.id());
 74: 		car.stream().map(c -> userMapper.userToUserDTO(c.getOwner())).toList();
 76: 		return car;
 77: 	}
 79: 	@Transactional(rollbackFor = { NotFoundException.class })
 80: 	@Override
 81: 	@CachePut(value = "cars", key = "#cid")
 82: 	public Car updateCar(long cid, CarDTO cardto) {
 83: 		log.info("Inside add car method");
 84: 		validator.validate(cardto);
 85: 		Car car1 = repository.findById(cid)
 86: 				.orElseThrow(() -> new NotFoundException("Car with id: " + cid + " " + "not found. !!!"));
 88: 		car1.setModel(cardto.model());
 89: 		car1.setPlateNo(cardto.plateNo());
 90: 		car1.setSeats(cardto.seats());
 92: 		var user = userService.getOneUser(cardto.owner_id());
 93: 		if (user == null) {
 94: 			throw new NotFoundException("Owner with id: " + cardto.owner_id()
 95: 					+ " not found. Please enter valide ownere id. !!!");
 96: 		}
 97: 		car1.setOwner(userMapper.dtoTOuser(user.get()));
 99: 		return repository.save(car1);
100: 	}
102: 	@Transactional(rollbackFor = { NotFoundException.class })
103: 	@Override
104: 	@CacheEvict(value = "cars", key = "#cid")
105: 	public void deleteCarByOwner(String username, long cid) {
106: 		log.info("Inside delete car method");
107: 		var user = userService.UserByUsername(username);
108: 		if (user == null) {
109: 			throw new NotFoundException("No user found with owner name: " + username);
110: 		}
112: 		if (repository.existsById(cid)) {
113: 			repository.deleteByOwnerId(cid, user.id());
114: 		} else {
115: 			throw new NotFoundException("Car with id: " + cid + " not found. !!!");
116: 		}
118: 	}
120: 	@Override
121: 	@Cacheable(value = "cars", key = "#cid")
122: 	public Optional<Car> getOneCar(Long cid) {
123: 		log.info("Inside get one car method");
124: 		return repository.findById(cid);
125: 	}
127: 	@Override
128: 	public List<CarDTO> getAll() {
129: 		log.info("Inside get all method in car service impl.");
130: 		var car = repository.findAll();
131: 		return carMapper.carTOdto(car);
132: 	}
133: }
```
- **Gotchas**:
  1. **Cache Type Collision on `"cars"`**: `updateCar` puts `Car` into `"cars"` (`@CachePut`), whereas `getOneCar` caches `Optional<Car>` (`@Cacheable`) under the same `Long` key `cid`! Calling `updateCar(5, ...)` followed by `getOneCar(5L)` causes `ClassCastException` in `TripMapper.tripDTOtoTrip`.
  2. **Dead Code on Lines 74–75**: `car.stream().map(...).toList();` discards the result and returns the `List<Car>` entity list (exposing `owner.password`).

---

### 8.3.2 `TripService.java` & `TripServiceImpl.java`
**Why This Exists:** Orchestrates trip creation, admin/driver-scoped updates, route/date search, pagination/sorting, and conditional deletion (only if zero bookings exist).

```java
// TripService.java (lines 1–44)
15: public interface TripService {
17: 	TripDTO addTrip(TripDTO trip);
19: 	TripDTO updateTrip(long tid,TripDTO trip);
21: 	TripDTO updateOwnTrip(long tid,long driverId,TripDTO trip);
23: 	List<TripDTO> getALL();
25: 	Page<TripDTO> getALL(int size, int page, String sortBy, String direction);
27: 	List<TripDTO> GetBySourceAndDestination(String source, String Desti);
29: 	List<TripDTO> GetBySourceAndDestOrDate(String source, String dest, String date);
31: 	TripDTO getOneTrip(int id); 
33: 	List<TripDTO> getByDriverName(String driverName);
35: 	Page<Trip> getByDriverId(long driverId, int page, int size,String sortBy, String direction);
37: 	boolean deleteTrip(long id);
39: 	boolean deleteOwnTrip(long driverId, long tripId);
44: }
```

```java
// TripServiceImpl.java (lines 40–228)
 40: @Service
 41: public class TripServiceImpl implements TripService {
 42: 	@Autowired private TripRepository tripRepository;
 45: 	@Autowired private UserRepository userRepository;
 48: 	@Autowired private TripMapper tripMapper;
 51: 	@Autowired private ObjectValidator<Object> validator;
 54: 	private Logger log = LoggerFactory.getLogger(TripServiceImpl.class);
 56: 	@Override
 57: 	@Transactional(rollbackFor = { ObjectNotValidateException.class, NullPointerException.class })
 58: 	public TripDTO addTrip(TripDTO dto) {
 59: 		log.info("Inside add trip method");
 60: 		Trip trip = tripMapper.tripDTOtoTrip(dto);
 61: 		validator.validate(trip);
 62: 		Trip trip2 = tripRepository.save(trip);
 63: 		return tripMapper.tripToTripDto(trip2);
 64: 	}
 67: 	@Override
 68: 	@Transactional(rollbackFor = { ObjectNotValidateException.class, NullPointerException.class })
 69: 	@CachePut(value = "trips", key = "#tid")
 70: 	public TripDTO updateTrip(long tid, TripDTO dto) {
 71: 		log.info("Inside update trip method");
 72: 		validator.validate(dto);
 73: 		Trip trip = tripRepository.findById(tid)
 74: 				.orElseThrow(() -> new NotFoundException("Trip with id: " + tid + " " + "not found exception. !!!"));
 76: 		trip.setStartDateTime(dto.startDateTime());
 77: 		trip.setDepartureDateTime(dto.departureDateTime());
 78: 		trip.setTotalSeats(dto.totalSeats());
 79: 		trip.setAvailableSeats(dto.availableSeats());
 81: 		Trip trip2 = tripRepository.save(trip);
 82: 		return tripMapper.tripToTripDto(trip2);
 83: 	}
 85: 	@Override
 86: 	@Transactional(rollbackFor = { ObjectNotValidateException.class, NullPointerException.class })
 87: 	public TripDTO updateOwnTrip(long tripid, long driverId, TripDTO tripdto) {
 88: 		log.info("Inside update trip method");
 89: 		validator.validate(tripdto);
 91: 		Trip trip = tripRepository.findByDriverId(driverId).get().stream().filter(t -> t.getId() == tripid).findFirst()
 92: 				.orElseThrow(() -> new NotFoundException("No Trip Found by Driver"));
 94: 		if (trip == null) { throw new NotFoundException("No Trip For Driver with id: " + driverId); }
 98: 		trip.setStartDateTime(tripdto.startDateTime());
 99: 		trip.setDepartureDateTime(tripdto.departureDateTime());
100: 		trip.setTotalSeats(tripdto.totalSeats());
101: 		trip.setAvailableSeats(tripdto.availableSeats());
103: 		Trip trip2 = tripRepository.save(trip);
104: 		return tripMapper.tripToTripDto(trip2);
105: 	}
107: 	@Override
108: 	public List<TripDTO> getALL() {
109: 		log.info("Inside getall trip method");
111: 		LocalDateTime cutoff = LocalDateTime.now().minusDays(2);
112: 		List<Trip> trips = tripRepository.findByStartDateTimeAfter(cutoff);
113: 		if (trips.isEmpty()) {
114: 			throw new NotFoundException("No Trips Found in database. " + "Please try later.");
115: 		}
117: 		return tripMapper.tripToTripDto(trips);
118: 	}
120: 	@Override
121: 	public Page<TripDTO> getALL(int size, int page, String sortBy, String direction) {
122: 		log.info("Inside getall trip method");
124: 		Sort sort = direction.equals("desc") ? Sort.by(sortBy).descending() : Sort.by(sortBy).ascending();
125: 		var pageable = PageRequest.of(page, size, sort);
126: 		Page<Trip> trips = tripRepository.findAll(pageable);
129: 		if (trips.isEmpty()) {
130: 			throw new NotFoundException("No Trips Found in database. " + "Please try later.");
131: 		}
133: 		Page<TripDTO> dto = trips.map(tripMapper::tripToTripDto);
134: 		return dto;
135: 	}
137: 	@Override
138: 	public List<TripDTO> GetBySourceAndDestination(String source, String Desti) {
139: 		log.info("Inside get by source and destination trip method");
140: 		List<Trip> trips = tripRepository.getBySourceAndDestination(source.toLowerCase(), Desti.toLowerCase());
142: 		if (trips.isEmpty()) {
143: 			throw new NotFoundException("No Trips Found with source: " + source + " Destination: " + Desti + " !!!");
144: 		}
146: 		return tripMapper.tripToTripDto(trips);
147: 	}
149: 	@Override
150: 	@Cacheable(value = "trips", key = "#tripid")
151: 	public TripDTO getOneTrip(int tripid) {
152: 		log.info("Inside get by id trip method");
153: 		return tripRepository.findById((long) tripid).map(tripMapper::tripToTripDto)
154: 				.orElseThrow(() -> new NotFoundException("Trip Not Found with trip id: " + tripid));
156: 	}
158: 	@Override
159: 	public List<TripDTO> getByDriverName(String driverName) {
160: 		log.info("Inside get By Driver Name Method");
161: 		User user = userRepository.findAll().stream()
162: 				.filter(u -> u.getUsername() != null && u.getUsername().equalsIgnoreCase(driverName)).findFirst()
163: 				.orElseThrow(() -> new NotFoundException("Driver Not Found"));
165: 		List<Trip> listoftrips = tripRepository.findByDriverId(user.getId()).get();
172: 		return tripMapper.tripToTripDto(listoftrips);
174: 	}
176: 	@Override
177: 	public List<TripDTO> GetBySourceAndDestOrDate(String source, String dest, String date) {
178: 		log.info("Inside Get by Source And Destination Or Date Method");
179: 		date = "%" + date + "%";
180: 		log.info(date);
182: 		List<Trip> trips = tripRepository.getBySourceAndDestinationOrDate(source, dest, date);
183: 		return trips.stream().map(tripMapper::tripToTripDto).toList();
184: 	}
186: 	@Override
187: 	@Transactional(rollbackFor = { NullPointerException.class })
188: 	@CacheEvict(value = "trips", key = "#tripId")
189: 	public boolean deleteTrip(long tripId) {
190: 		int rows = tripRepository.deleteTripIfNoBookings(tripId);
194: 		return rows > 0;
199: 	}
201: 	@Override
202: 	@Transactional(rollbackFor = { NullPointerException.class })
203: 	@CacheEvict(value = "trips", key = "#tripId")
204: 	public boolean deleteOwnTrip(long driverId, long tripId) {
207: 		int rows = tripRepository.deleteOwnTripIfNoBookings(driverId, tripId);
209: 		return rows > 0;
215: 	}
217: 	@Override
218: 	public Page<Trip> getByDriverId(long driverId, int page, int size, String sortBy, String direction) {
221: 		Sort sort = direction.equals("desc") ? Sort.by(sortBy).descending() : Sort.by(sortBy).ascending();
223: 		var pageable = PageRequest.of(page, size, sort);
225: 		return tripRepository.findByDriverId(driverId, pageable);
226: 	}
228: }
```
- **Gotchas**:
  1. **Zero-Indexed Pagination Default**: `TripController.search` and `getByDriverId` default `page=1`, which `PageRequest.of(page, size, sort)` interprets as the **second** page (since Spring `PageRequest` is 0-indexed!). If only 1 page exists, it throws `NotFoundException`.
  2. **Cache Key Type Mismatch**: `updateTrip` caches under `Long` (`#tid`), while `getOneTrip` caches under `Integer` (`#tripid`), so `getOneTrip(1)` misses `updateTrip(1L, ...)`'s cache entry.
  3. **In-Memory Full Table Scan (`getByDriverName`)**: Loads `userRepository.findAll()` to match `driverName`.

---

## 8.4 Booking, Payment, Review & Logging Services

### 8.4.1 `BookingService.java` & `BookingServiceImpl.java`
**Why This Exists:** Validates seat availability & future departure times, atomically decrements `Trip.availableSeats`, persists `Booking`, dispatches async passenger & driver confirmation emails, and handles cancellations.

```java
// BookingService.java (lines 1–24)
11: public interface BookingService {
13: 	Booking addBooking(BookDTO dto) throws MessagingException;
15: 	List<Booking> getAll();
17: 	Optional<Booking> getOne(long pid);
19: 	List<Booking> getBookingByPassengerName(long id);
21: 	boolean cancelBooking(long book_id);
23: 	List<Booking> getByTripId(long tripId);
24: }
```

```java
// BookingServiceImpl.java (lines 36–155)
 36: @Service
 37: public class BookingServiceImpl implements BookingService {
 39: 	private Logger log = LoggerFactory.getLogger(BookingServiceImpl.class);
 41: 	@Autowired private ObjectValidator<Object> validator;
 44: 	@Autowired private BookingRepository repository;
 47: 	@Autowired private UserRepository userRepo;
 50: 	@Autowired private UserService userService;
 53: 	@Autowired private TripRepository tripRepository;
 56: 	@Autowired private TripService tripService;
 59: 	@Autowired private TripMapper mapper;
 62: 	@Autowired private MailService mailService;
 65: 	@Autowired private UserMapper userMapper;
 68: 	@Transactional(rollbackFor = { IllegalStateException.class, NotFoundException.class })
 69: 	@CachePut(cacheNames = {"bookings", "trips"}, key = "#result.id")
 70: 	@Override
 71: 	public Booking addBooking(BookDTO dto) throws MessagingException {
 72: 		log.info("Inside add booking method");
 73: 		validator.validate(dto);
 75: 		Trip trip = tripRepository.findById(dto.trip_id())
 77: 				.orElseThrow(() -> new NotFoundException("Trip not found for id: " + dto.trip_id()));
 79: 		if (trip.getDepartureDateTime() != null && trip.getDepartureDateTime().isBefore(LocalDateTime.now())) {
 80: 	        throw new IllegalStateException("Cannot book past trips");
 81: 	    }
 83: 	    if (trip.getAvailableSeats() < dto.seatsBooked()) {
 84: 	        throw new IllegalStateException("Not enough seats available");
 85: 	    }
 88: 		var user = userService.getOneUser(dto.passenger_id());
 89: 		if (user == null) {
 90: 			throw new NotFoundException("User not found with passenger id: " + dto.passenger_id());
 92: 		}
 94: 		Booking book = new Booking();
 95: 		book.setTrip(trip);
 96: 		book.setSeatsBooked(dto.seatsBooked());
 97: 		book.setDate(dto.date());
 98: 		book.setTime(dto.time());
 99: 		book.setStatus(dto.status().toUpperCase());
100: 		book.setPassenger(userMapper.dtoTOuser(user));
102: 		trip.setAvailableSeats(trip.getAvailableSeats() - dto.seatsBooked());
104: 		tripRepository.save(trip);
106: 		sendNotification(book);
108: 		return repository.save(book);
109: 	}
111: 	@Override public List<Booking> getAll() { return repository.findAll(); }
117: 	@Override public List<Booking> getBookingByPassengerName(long id) { return repository.findByPassenger(id); }
123: 	@Override @Cacheable(value = "bookings", key = "#bid")
125: 	public Optional<Booking> getOne(long bid) { return repository.findById(bid); }
130: 	@Override @Transactional @CacheEvict(value = "bookings", key = "#book_id")
133: 	public boolean cancelBooking(long book_id) {
135: 		Booking book = repository.findById(book_id).get();
136: 		if (book != null && book.getStatus().equalsIgnoreCase("CONFIRM")) {
137: 			book.setStatus("CANCEL");
138: 			repository.save(book);
139: 			return true;
140: 		}
141: 		return false;
142: 	}
144: 	@Override public List<Booking> getByTripId(long tripId) { return repository.findByTrip(tripId); }
150: 	public void sendNotification(Booking book) throws MessagingException {
151: 		mailService.confirmEmailtoPassenger(book.getPassenger().getEmail(), book);
152: 		mailService.confirmEmailtoDriver(book);
153: 	}
154: }
```
- **Gotchas**:
  1. **Cache Poisoning (Line 69)**: `@CachePut(cacheNames = {"bookings", "trips"}, key = "#result.id")` writes a `Booking` into BOTH `"bookings"` AND `"trips"`! Also `getOne` caches `Optional<Booking>`, colliding with `addBooking`'s `Booking` under `"bookings"`.
  2. **Email Sent Before DB Save (Lines 106–108)**: `sendNotification(book)` runs **before** `repository.save(book)`, so `book.getId()` is `null` in the driver email template (`DriverEmailTemplate.html`), and if `repository.save(book)` fails, the emails were already queued!
  3. **Cancellation Does Not Restore Seats (Lines 133–142)**: `cancelBooking` flips status to `"CANCEL"` (only if status was `"CONFIRM"`), without adding `book.getSeatsBooked()` back to `trip.availableSeats`.
  4. **No Pessimistic Lock**: Concurrent bookings on the last seat rely only on MySQL default `REPEATABLE READ` (no `@Lock(LockModeType.PESSIMISTIC_WRITE)`), creating a lost-update race condition under high concurrency.

---

### 8.4.2 `PaymentService.java` & `PaymentServiceImpl.java`
**Why This Exists:** Validates and persists `Payment` records linked to `Booking`s and provides queries by payment ID, booking ID, trip ID, or driver ID.

```java
// PaymentServiceImpl.java (lines 22–86)
22: @Service
23: public class PaymentServiceImpl implements PaymentService {
25: 	private Logger log = LoggerFactory.getLogger(PaymentServiceImpl.class);
27: 	@Autowired private PaymentRepository repository;
30: 	@Autowired private ObjectValidator<PaymentDTO> validator;
33: 	@Autowired private PaymentMapper paymentMapper;
36: 	@Transactional(rollbackFor = { ObjectNotValidateException.class })
37: 	@Override
38: 	@CachePut(value = "payments", key = "#result.id")
39: 	public PaymentDTO addPayment(PaymentDTO paymentdto) {
40: 		log.info("Inside add Payment method");
41: 		validator.validate(paymentdto);
42: 		var payment = paymentMapper.DTOtoEntity(paymentdto);
43: 		var payment2 = repository.save(payment);
44: 		return paymentMapper.EntitytoDTO(payment2);
45: 	}
47: 	@Override
48: 	@Cacheable(value = "payments", key = "#paymentid")
49: 	public PaymentDTO getOne(int paymentid) {
51: 		Payment payment = repository.findById(paymentid);
52: 		if (payment == null) {
53: 			throw new NotFoundException("No Payment found for id: " + paymentid);
54: 		}
55: 		return paymentMapper.EntitytoDTO(payment);
56: 	}
58: 	@Override public List<PaymentDTO> getByBookingId(long bookingid) { return paymentMapper.EntitytoDTO(repository.findByBookingId(bookingid)); }
65: 	@Override public List<PaymentDTO> getByTripId(int trip_id) { return paymentMapper.EntitytoDTO(repository.findByTripId(trip_id)); }
72: 	@Override public List<PaymentDTO> getPaymentForDriver(long driver_id) { return paymentMapper.EntitytoDTO(repository.findPaymentForDriver(driver_id)); }
79: 	@Override public List<PaymentDTO> getAllPayment() { return paymentMapper.EntitytoDTO(repository.findAll()); }
86: }
```
- **CRITICAL BUG (Line 38)**: `addPayment` returns `PaymentDTO`, which has **no `id` property** (`booking_id`, `amount`, `status`, `method`, `date`, `time`). Spring Cache evaluates `#result.id` after `addPayment` returns and throws `SpelEvaluationException: EL1008E: Property or field 'id' cannot be found on object of type 'com.api.dto.PaymentDTO'`!

---

### 8.4.3 `ReviewService.java` & `ReviewServiceImpl.java`
**Why This Exists:** Validates and persists user ratings/comments for trips and supports admin or owner-verified review deletion.

```java
// ReviewServiceImpl.java (lines 30–143)
 30: @Service
 31: public class ReviewServiceImpl implements ReviewService {
 33: 	@Autowired private ReviewRepository repository;
 36: 	@Autowired private UserService userService;
 39: 	@Autowired private TripRepository tripRepository;
 42: 	@Autowired private TripMapper mapper;
 45: 	@Autowired private UserMapper reviewerMapper;
 48: 	private Logger log = LoggerFactory.getLogger(ReviewServiceImpl.class);
 50: 	@Autowired private ObjectValidator<ReviewDTO> validator;
 53: 	@Transactional(rollbackFor = { NotFoundException.class, NullPointerException.class })
 54: 	@Override
 55: 	@CachePut(value = "reviews", key = "#result.id")
 56: 	public Review addReviews(ReviewDTO reviewdto) {
 58: 		validator.validate(reviewdto);
 60: 		Review review = new Review();
 61: 		review.setRating(reviewdto.rating());
 62: 		review.setComment(reviewdto.comment());
 63: 		review.setDate(reviewdto.date());
 64: 		review.setTime(reviewdto.time());
 66: 		var reviewer = userService.getOneUser(reviewdto.reviewer_id());
 67: 		if (reviewer == null) { throw new NotFoundException("Reviewer not found for id: " + reviewdto.reviewer_id()); }
 70: 		review.setReviewer(reviewerMapper.dtoTOuser(reviewer));
 72: 		var subject = userService.getOneUser(reviewdto.subject_id());
 73: 		if (subject == null) { throw new NotFoundException("Subject not found for id: " + reviewdto.subject_id()); }
 76: 		review.setSubject(reviewerMapper.dtoTOuser(subject));
 78: 		Trip trip = tripRepository.findById(reviewdto.trip_id())
 79: 				.orElseThrow(() -> new NotFoundException("Trip not found for id: " + reviewdto.trip_id()));
 82: 		review.setTrip(trip);
 84: 		return repository.save(review);
 85: 	}
 87: 	@Override public List<Review> getAll() { return repository.findAll(); }
 93: 	@Override @Cacheable(value = "reviews", key = "#reviewId")
 95: 	public Review getOne(long reviewId) {
 97: 		return repository.findById(reviewId)
 98: 				.orElseThrow(() -> new NotFoundException("Review not found for id: " + reviewId));
 99: 	}
101: 	@Override public List<Review> getByTripId(int tripId) { return repository.findByTripId(tripId); }
107: 	@Transactional(rollbackFor = { NotFoundException.class })
109: 	@CacheEvict(value = "reviews", key = "#reviewId")
110: 	public void deleteReview(long reviewId) {
112: 		if (!repository.existsById(reviewId)) { throw new NotFoundException("Reviews not found with id: " + reviewId); }
115: 		try { repository.deleteById(reviewId); } catch (InternalServerError e) { ... }
120: 	}
123: 	@Transactional(rollbackFor = { NotFoundException.class, NullPointerException.class })
125: 	@CacheEvict(value = "reviews", key = "#reviewId")
126: 	public void deleteOwnReview(long reviewId, long userId) {
128: 		Review review = repository.findById(reviewId)
129: 				.orElseThrow(() -> new NotFoundException("Review not found with id: " + reviewId));
131: 		if (review.getReviewer() != userId) {
132: 			throw new NotFoundException("No Reviews found by passenger with id: " + userId);
133: 		}
135: 		try { repository.deleteById(reviewId); } catch (InternalServerError e) { ... }
141: 	}
143: }
```
- **Line 131**: Ownership check compares `review.getReviewer()` (`Long`) against `userId` (`long`, unboxed).
- **Line 58**: `validator.validate(reviewdto)` runs on `ReviewDTO`, which has no validation annotations; Hibernate still enforces `@NotNull`/`@NotEmpty` on `Review` entity fields at flush time!

---

### 8.4.4 `APILogsService.java` & `APILogsServiceImpl.java`
**Why This Exists:** Persists HTTP audit records generated by `UniqueIdFilter`.

```java
// APILogsService.java (lines 1–11)
 5: public interface APILogsService {
 7: 	APILogs addLogs(String transactionId, String conversationId,
 8:             String requestURL, int status,
 9:             String requestBody, String responseBody);
11: }
```

```java
// APILogsServiceImpl.java (lines 14–43)
14: @Service
15: public class APILogsServiceImpl implements APILogsService {
17: 	@Autowired private APILogsRepository apiLogsRepository;
19: 	private Logger log = LoggerFactory.getLogger(APILogsRepository.class);
20: 	private List<?> response; // unused field
22: 	@Override
23: 	public APILogs addLogs(String transactionId, String conversationId,
24:             String requestURL, int status,
25:             String requestBody, String responseBody) {
27: 		log.info("Inside API Logs Save Method");
28: 		APILogs apiLogs = new APILogs();
29: 		apiLogs.setConversationId(conversationId);
30: 		apiLogs.setTransactionId(transactionId);
31: 		apiLogs.setRequest(requestBody);
32: 		if(responseBody.length() > 255) {
33: 			responseBody = responseBody.substring(0, 255);
34: 		}
35: 		apiLogs.setResponse(responseBody);
36: 		apiLogs.setNotification(String.valueOf(status));
37: 		apiLogs.setContract(requestURL);
40: 		return apiLogsRepository.save(apiLogs);
41: 	}
43: }
```
- **Lines 32–34**: Safely truncates `responseBody` to 255 chars, but leaves `requestBody` untruncated (and note `LoggerFactory.getLogger(APILogsRepository.class)` uses the repository class name instead of `APILogsServiceImpl.class`).
