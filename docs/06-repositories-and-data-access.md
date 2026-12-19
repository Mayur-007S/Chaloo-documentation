# Chapter 6: Spring Data JPA Repositories & SQL Queries

Chaloo uses Spring Data JPA (`JpaRepository`) interfaces in `com.api.repository` to eliminate boilerplate CRUD SQL while mixing derived query methods, JPQL queries, and MySQL-native SQL queries.

---

## 6.1 `UserRepository.java`

### Why This Exists
Provides CRUD and lookup queries on the `users` table by `username`, `email`, `id`, and `phone`, plus a multi-column existence check and password-hash projection for `UserMapper`.

### Exact File Content
```java
 1: package com.api.repository;
 2: 
 3: import java.util.List;
 4: import java.util.Optional;
 5: 
 6: import org.springframework.data.jpa.repository.JpaRepository;
 7: import org.springframework.data.jpa.repository.Query;
 8: import org.springframework.data.repository.query.Param;
 9: 
10: import com.api.model.User;
11: 
12: public interface UserRepository extends JpaRepository<User, Long>{
13: 
14:     @Query(value = "SELECT * FROM users WHERE username = :u", nativeQuery = true)
15:     User findByUsername(@Param("u") String u);
16: 	
17: 	User findByEmail(String email);
18: 	
19: 	User findById(int id);
20: 	
21: 	Optional<User> findById(Long id);
22: 	
23: 	Optional<User> findByPhone(String phone);
24: 	
25: 	@Query(value = "SELECT * FROM users WHERE username = :username OR "
26: 			+ "email = :email OR phone = :phone", nativeQuery = true)
27: 	Optional<List<User>> userExistOrNot(
28: 			@Param("username") String username, 
29: 			@Param("email") String email, 
30: 			@Param("phone") String phone);
31:  
32: 	@Query(value = "SELECT password FROM users WHERE email = :email", nativeQuery = true)
33: 	String findPasswordByEmail(@Param("email") String email);
34: }
```

### Line-by-Line Breakdown & Gotchas
- **Lines 14–15**: Native SQL lookup by `username`. Returns `null` if not found, or throws `IncorrectResultSizeDataAccessException` if duplicate usernames exist.
- **Line 17 (`findByEmail`)**: Derived query (`SELECT u FROM User u WHERE u.email = ?1`).
- **Lines 19 & 21**: Overloads `findById(int)` (returns `User` or `null`) and `findById(Long)` (standard `CrudRepository` signature returning `Optional<User>`).
- **Lines 25–30 (`userExistOrNot`)**: **Trap!** In Spring Data JPA, a query returning `Optional<List<User>>` wraps an empty result as `Optional.of(Collections.emptyList())`—meaning `.isPresent()` is **always `true`**!
- **Lines 32–33 (`findPasswordByEmail`)**: Native scalar projection returning only the BCrypt `password` column for `UserMapper.dtoTOuser`.

---

## 6.2 `PasswordResetTokenRepository.java`

### Why This Exists
Queries `password_reset_tokens` by the random UUID token string or by the associated `User` entity so existing tokens can be overwritten or invalidated.

### Exact File Content
```java
 1: package com.api.repository;
 2: 
 3: import java.util.Optional;
 4: 
 5: import org.springframework.data.jpa.repository.JpaRepository;
 6: import org.springframework.stereotype.Repository;
 7: 
 8: import com.api.model.PasswordResetToken;
 9: import com.api.model.User;
10: 
11: @Repository
12: public interface PasswordResetTokenRepository extends JpaRepository<PasswordResetToken, Long> {
13:     Optional<PasswordResetToken> findByToken(String token);
14:     
15:     Optional<PasswordResetToken> findByUser(User user);
16: }
```
- **Lines 13 & 15**: Standard Spring Data derived queries joining on `token` and `user_id`.

---

## 6.3 `CarRepository.java`

### Why This Exists
Manages CRUD and owner-scoped queries on `cars`, using `@EntityGraph` to avoid N+1 owner queries during `findAll()`.

### Exact File Content
```java
 1: package com.api.repository;
 2: 
 3: import java.util.List;
 4: 
 5: import org.springframework.data.jpa.repository.EntityGraph;
 6: import org.springframework.data.jpa.repository.JpaRepository;
 7: import org.springframework.data.jpa.repository.Modifying;
 8: import org.springframework.data.jpa.repository.Query;
 9: import org.springframework.data.repository.query.Param;
10: import org.springframework.transaction.annotation.Transactional;
11: 
12: import com.api.dto.CarDTO;
13: import com.api.model.Car;
14: 
15: public interface CarRepository extends JpaRepository<Car, Long> {
16: 
17: 	@Query(value = "SELECT * FROM cars where owner_id=:id", nativeQuery = true)
18: 	List<Car> findByOwnerId(@Param("id") long id);
19: 	
20: 
21: 	@EntityGraph(attributePaths = "owner")
22:     List<Car> findAll();
23: 	
24: 	
25: 	@Transactional
26: 	@Modifying
27: 	@Query(value = "DELETE FROM cars where id =:id and owner_id =:ownerid;", nativeQuery = true)
28: 	void deleteByOwnerId(@Param("id") long id, @Param("ownerid") long ownerid);
29: 	
30: }
```
- **Lines 17–18**: Native SQL fetching all cars belonging to `owner_id`.
- **Lines 21–22 (`@EntityGraph(attributePaths = "owner")`)**: Overrides `JpaRepository.findAll()` to fetch `Car` + `User owner` in a single `LEFT JOIN` SQL query.
- **Lines 25–28**: `@Transactional` + `@Modifying` native `DELETE` ensuring a driver can delete a car only if both `id` and `owner_id` match.

---

## 6.4 `TripRepository.java`

### Why This Exists
Provides trip lookup, paginated driver listings, route/date search, conditional safe deletion (only if no bookings exist), and 30-minute upcoming-trip reminder queries.

### Exact File Content
```java
 1: package com.api.repository;
 2: 
 3: import java.util.List;
 4: import java.util.Optional;
 5: import org.springframework.data.domain.Page;
 6: import org.springframework.data.domain.Pageable;
 7: import org.springframework.data.jpa.repository.JpaRepository;
 8: import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
 9: import org.springframework.data.jpa.repository.Modifying;
10: import org.springframework.data.jpa.repository.Query;
11: import org.springframework.data.repository.query.Param;
12: 
13: import com.api.model.Booking;
14: import com.api.model.Trip;
15: 
16: import jakarta.transaction.Transactional;
17: import java.time.LocalDateTime;
18: 
19: 
20: public interface TripRepository extends JpaRepository<Trip, Long>, JpaSpecificationExecutor<Trip>{
21: 
22: 	@Modifying
23: 	@Query(value = "SELECT * FROM trips WHERE source = :s and destination = :d", nativeQuery = true)
24: 	List<Trip> getBySourceAndDestination(@Param("s") String source, @Param("d") String Desti);
25: 	
26: 	Optional<Trip> findById(int id);
27: 	
28: 	@Modifying
29: 	@Query(value = "SELECT * FROM trips WHERE driver_id = :did", nativeQuery = true)
30: 	Optional<List<Trip>> findByDriverId(@Param(value = "did") long did);
31: 	
32: 	@Query(value = "SELECT * FROM trips WHERE driver_id = :did", nativeQuery = true)
33: 	Page<Trip> findByDriverId(@Param(value = "did") long did, Pageable pageable);
34: 	
35: 	Page<Trip> findAll(Pageable pageable);
36: 	
37: 	@Modifying
38: 	@Query(value = "SELECT * FROM chaloo_db.trips WHERE "
39: 			+ "source =:source AND destination =:dest "
40: 			+ "AND start_date_time LIKE :date;", nativeQuery = true)
41: 	List<Trip> getBySourceAndDestinationOrDate(
42: 			@Param("source") String source, 
43: 			@Param("dest") String dest,
44: 			@Param("date") String date
45: 				);
46: 	
47: 	@Modifying
48: 	@Transactional
49: 	@Query(value = "DELETE FROM trips as t WHERE t.id=:tripId "
50: 			+ "AND t.driver_id=:driverId "
51: 			+ "AND NOT EXISTS (SELECT 1 FROM bookings as b "
52: 			+ "WHERE b.trip_id=:tripId);", nativeQuery = true)
53: 	int deleteOwnTripIfNoBookings(@Param("driverId") long driverId,@Param("tripId") long tripId);
54: 
55: 	@Modifying
56: 	@Transactional
57: 	@Query(value = "DELETE FROM trips as t WHERE t.id=:tripId "
58: 			+ "AND NOT EXISTS (SELECT 1 FROM bookings as b "
59: 			+ "WHERE b.trip_id=:tripId)", nativeQuery = true)
60: 	int deleteTripIfNoBookings(@Param("tripId") long tripId);
61: 	
62: 	List<Trip> findByStartDateTimeAfter(LocalDateTime startDateTime);
63: 	
64: 	@Query(value = "SELECT * "
65: 			+ "FROM chaloo_db.trips "
66: 			+ "WHERE start_date_time BETWEEN NOW() "
67: 			+ "AND DATE_ADD(NOW(), interval :time MINUTE)", nativeQuery = true)
68: 	List<Trip> findByInTimeMinutes(@Param("time") int time); 
69: }
```

### "Future-Me" Gotchas
1. **`@Modifying` on `SELECT` Queries (Lines 22, 28, 37)**: `getBySourceAndDestination`, `findByDriverId`, and `getBySourceAndDestinationOrDate` are annotated with `@Modifying` even though they are `SELECT` queries! In Spring Data JPA, `@Modifying` routes the query to `executeUpdate()` rather than `getResultList()`, throwing `InvalidDataAccessApiUsageException` / `Not supported for DML operations` at runtime!
2. **Hardcoded `chaloo_db.` Schema Prefix (Lines 38 & 65)**: Breaks immediately if `DATABASE_URL` points to a schema with any name other than `chaloo_db`.
3. **MySQL-Only `DATE_ADD` (Line 67)**: Prevents running repository queries directly against H2 unless MySQL compatibility mode is enabled.
4. **Pagination Default Sort Column**: `TripController.getByDriverId` passes `sortBy="start_date_time"` (SQL column name) because line 32 is a native query (`SELECT * FROM trips`), whereas `TripController.search` passes `sortBy="id"` for derived `findAll(Pageable)`.

---

## 6.5 `BookingRepository.java`

### Why This Exists
Fetches bookings by passenger ID, by trip ID, or by confirmed status within the next 30 minutes for scheduled passenger reminders.

### Exact File Content
```java
 1: package com.api.repository;
 2: 
 3: import java.util.List;
 4: import java.util.Optional;
 5: 
 6: import org.springframework.data.jpa.repository.JpaRepository;
 7: import org.springframework.data.jpa.repository.Query;
 8: import org.springframework.data.repository.query.Param;
 9: import com.api.model.Booking;
10: import com.api.model.Trip;
11: 
12: public interface BookingRepository extends JpaRepository<Booking, Long> {
13: 
14: 	@Query(value = "SELECT * FROM bookings WHERE passenger_id = :pid", nativeQuery = true)
15: 	List<Booking> findByPassenger(@Param("pid") long pass_id);
16: 	
17: 	@Query(value = "SELECT * FROM bookings WHERE trip_id =:tripid", nativeQuery = true)
18: 	List<Booking> findByTrip(@Param("tripid") long tripid);
19: 	
20: 	@Query(value = "SELECT b.* FROM bookings b "
21: 			+ "JOIN trips t ON t.id = b.trip_id "
22: 			+ "WHERE b.status = 'CONFIRM' "
23: 			+ "AND t.start_date_time >= NOW() "
24: 			+ "AND t.start_date_time < DATE_ADD(NOW(), INTERVAL 30 MINUTE)", 
25: 			nativeQuery = true)
26: 	List<Booking> findByBookedTripStartTime(@Param("minute") int minute);
27: }
```

### "Future-Me" Gotchas
- **Unused `@Param("minute")` (Line 26)**: SQL hardcodes `INTERVAL 30 MINUTE`, ignoring the `minute` argument passed by `EmailScheduling`.
- **Exact Status String `'CONFIRM'` (Line 22)**: If a passenger books with `"CONFIRMED"` (as documented in `Booking.java` and `chalooAPIs.yml`!), this reminder query ignores it.

---

## 6.6 `PaymentRepository.java`

### Why This Exists
Looks up payments by ID, `booking_id`, `trip_id` (via join to `bookings`), and `driver_id` (via JPQL join `Payment -> Booking -> Trip -> Driver`).

### Exact File Content
```java
 1: package com.api.repository;
 2: 
 3: import java.util.List;
 4: 
 5: import org.springframework.data.jpa.repository.JpaRepository;
 6: import org.springframework.data.jpa.repository.Query;
 7: import org.springframework.data.repository.query.Param;
 8: 
 9: import com.api.model.Payment;
10: 
11: public interface PaymentRepository extends JpaRepository<Payment, Long> {
12: 
13: 	Payment findById(int id);
14: 
15: 	@Query(value = "SELECT * FROM chaloo_db.payments as " + "p where p.booking_id=:bookingId", nativeQuery = true)
16: 	List<Payment> findByBookingId(@Param("bookingId") long booking_id);
17: 
18: 	@Query(value = "SELECT b.id,b.amount,b.method,b.status,b.date,b.time,b.booking_id "
19: 			+ "FROM bookings as p, payments as b "
20: 			+ "where p.id = b.booking_id and p.trip_id= :tripid", nativeQuery = true)
21: 	List<Payment> findByTripId(@Param("tripid") long trip_id);
22: 
23: 	@Query("SELECT p FROM Payment p " +
24: 		       "JOIN p.booking b " +
25: 		       "JOIN b.trip t " +
26: 		       "WHERE t.driver.id = :driverId")
27: 	List<Payment> findPaymentForDriver(@Param("driverId") long driverId);
28: }
```
- **Line 15**: Hardcodes `chaloo_db.payments`.
- **Lines 18–21**: Uses implicit join between `bookings` (aliased `p`) and `payments` (aliased `b`).
- **Lines 23–27**: Clean JPQL traversal across entity associations (`p.booking`, `b.trip`, `t.driver.id`).

---

## 6.7 `ReviewRepository.java`

### Why This Exists
Fetches all reviews written for a given `trip_id`.

### Exact File Content
```java
 1: package com.api.repository;
 2: 
 3: import java.util.List;
 4: 
 5: import org.springframework.data.jpa.repository.JpaRepository;
 6: import org.springframework.data.jpa.repository.Query;
 7: import org.springframework.data.repository.query.Param;
 8: 
 9: import com.api.model.Review;
10: 
11: public interface ReviewRepository extends JpaRepository<Review, Long> {
12: 
13: 	@Query(value = "SELECT * FROM reviews where trip_id =:tripid", nativeQuery = true)
14: 	List<Review> findByTripId(@Param("tripid") long tripid);
15: }
```

---

## 6.8 `APILogsRepository.java`

### Why This Exists
Standard Spring Data CRUD repository used by `APILogsServiceImpl` to persist `APILogs` entries on every HTTP request.

### Exact File Content
```java
 1: package com.api.repository;
 2: 
 3: import org.springframework.data.jpa.repository.JpaRepository;
 4: 
 5: import com.api.model.APILogs;
 6: 
 7: public interface APILogsRepository extends JpaRepository<APILogs, Long> {
 8: 
 9: }
```
