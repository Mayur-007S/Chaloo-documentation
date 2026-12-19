# Chapter 7: Custom Exceptions & Global Error Handling

Chaloo centralizes controller exception translation inside `@RestControllerAdvice` (`GlobalExceptionHandler`), converting domain exceptions into structured `ErrorResponse` JSON payloads (or `Set<String>` text for validation failures) rather than leaking Java stack traces to API consumers.

---

## 7.1 Custom Exception & Response Models (`com.api.customeexceptions`)

*(Note the package spelling `customeexceptions` throughout the codebase.)*

### 7.1.1 `ErrorResponse.java`
**Why This Exists:** Standardized JSON error envelope returned by `GlobalExceptionHandler`, stamping each failure with a random UUID (`id`), summary `message`, exception `details`, and an ISO-8601 `timestamp`.

```java
 1: package com.api.customeexceptions;
 2: 
 3: import java.time.LocalDateTime;
 4: import java.time.format.DateTimeFormatter;
 5: import java.util.UUID;
 6: 
 7: public class ErrorResponse {
 8: 
 9: 	private String id;
10: 	private String message;
11: 	private String details;
12: 	private String timestamp;
13: 	
14: 	public ErrorResponse(String message, String details) {
15: 		this.id = UUID.randomUUID().toString();
16: 		this.message = message;
17: 		this.details = details;
18: 		this.timestamp = LocalDateTime.now().format(DateTimeFormatter.ISO_DATE_TIME);
19: 	}
20: 
21: 	public String getId() { return id; }
22: 	public String getMessage() { return message; }
23: 	public String getDetails() { return details; }
24: 	public String getTimestamp() { return timestamp; }
25: }
```
- **Lines 15 & 18**: Auto-generates `id` and `timestamp` at instantiation; getters allow Jackson serialization without setters (immutable error DTO).

---

### 7.1.2 `NotFoundException.java`
**Why This Exists:** Thrown whenever a requested `User`, `Car`, `Trip`, `Booking`, `Payment`, or `Review` ID/query yields no result. Mapped to HTTP `404 Not Found`.
```java
1: package com.api.customeexceptions;
2: 
3: public class NotFoundException extends RuntimeException{
4: 	public NotFoundException(String message) {
5: 		super(message);
6: 	}
7: }
```

---

### 7.1.3 `ObjectNotValidateException.java`
**Why This Exists:** Thrown by `ObjectValidator.validate(T)` when one or more Jakarta Bean Validation constraints fail; carries the `Set<String>` of human-readable violation messages.
```java
 1: package com.api.customeexceptions;
 2: 
 3: import java.util.Set;
 4: 
 5: @SuppressWarnings("serial")
 6: public class ObjectNotValidateException extends RuntimeException {
 7: 
 8: 	private final Set<String> errorMessage;
 9: 
10: 	public ObjectNotValidateException(Set<String> errorMessage) {
11: 		this.errorMessage = errorMessage;
12: 	}
13: 
14: 	public Set<String> getErrorMessage() {
15: 		return errorMessage;
16: 	}	
17: }
```

---

### 7.1.4 `BookingCreationException.java`
**Why This Exists:** Thrown by `BookingController.addBookings` if `BookingService.addBooking` returns `null`.
```java
1: package com.api.customeexceptions;
2: 
3: public class BookingCreationException extends RuntimeException {
4: 
5: 	public BookingCreationException(String message) {
6: 		super(message);
7: 	}
8: 
9: }
```

---

### 7.1.5 `BookingCanceletionException.java`
**Why This Exists:** Thrown by `BookingController.cancelBooking` when `service.cancelBooking(bookid)` returns `false` (e.g., booking status is not `"CONFIRM"`). *(Note spelling `Canceletion`.)*
```java
1: package com.api.customeexceptions;
2: 
3: public class BookingCanceletionException extends RuntimeException {	
4: 	public BookingCanceletionException(String message) {
5: 		super(message);
6: 	}
7: }
```

---

### 7.1.6 `MailExceptions.java`
**Why This Exists:** Custom `RuntimeException` intended for SMTP / email template errors (`GlobalExceptionHandler` maps it to HTTP `500`, though `MailServiceImpl` currently catches exceptions internally and logs them without throwing `MailExceptions`).
```java
1: package com.api.customeexceptions;
2: 
3: public class MailExceptions extends RuntimeException{
4: 	public MailExceptions(String message) {
5: 		super(message);
6: 	}
7: }
```

---

## 7.2 `src/main/java/com/api/exceptionhandler/GlobalExceptionHandler.java`

### Why This Exists
Provides a single `@RestControllerAdvice` interceptor across all `@RestController` endpoints to translate Java exceptions into consistent HTTP status codes and JSON `ErrorResponse` bodies.

### Exact File Content
```java
 1: package com.api.exceptionhandler;
 2: 
 3: import org.springframework.http.HttpStatus;
 4: import org.springframework.http.ResponseEntity;
 5: import org.springframework.web.bind.annotation.ExceptionHandler;
 6: import org.springframework.web.bind.annotation.RestControllerAdvice;
 7: import org.springframework.web.client.HttpServerErrorException.InternalServerError;
 8: 
 9: import com.api.customeexceptions.BookingCanceletionException;
10: import com.api.customeexceptions.BookingCreationException;
11: import com.api.customeexceptions.ErrorResponse;
12: import com.api.customeexceptions.MailExceptions;
13: import com.api.customeexceptions.NotFoundException;
14: import com.api.customeexceptions.ObjectNotValidateException;
15: 
16: import jakarta.mail.MessagingException;
17: 
18: @RestControllerAdvice
19: public class GlobalExceptionHandler {
20: 
21: 	@ExceptionHandler(ObjectNotValidateException.class)
22: 	public ResponseEntity<String> handleObjectNotValidException(ObjectNotValidateException e){
23: 		return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(e.getErrorMessage().toString());
24: 	}
25: 	
26: 	@ExceptionHandler(NotFoundException.class)
27: 	public ResponseEntity<ErrorResponse> handleNotFoundException(NotFoundException e){
28: 		ErrorResponse errorResponse = new ErrorResponse("Not Found Exception", e.getMessage());
29: 		return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorResponse);
30: 	}
31: 	
32: 	@ExceptionHandler(InternalServerError.class)
33: 	public ResponseEntity<ErrorResponse> handleInternalServerException(InternalServerError e){
34: 		ErrorResponse errorResponse = new ErrorResponse("Internal Server Exception", e.getMessage());
35: 		return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(errorResponse);
36: 	}
37: 	
38: 	@ExceptionHandler(NullPointerException.class)
39: 	public ResponseEntity<ErrorResponse> handleNullPointerException(NullPointerException e){
40: 		ErrorResponse errorResponse = new ErrorResponse("Null Pointe Exception", e.getMessage());
41: 		return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(errorResponse);
42: 	}
43: 	
44: 	@ExceptionHandler(BookingCreationException.class)
45: 	public ResponseEntity<ErrorResponse> handleBookingCreationException(BookingCreationException e){
46: 		ErrorResponse errorResponse = new ErrorResponse("Booking Creation Exception", e.getMessage());
47: 		return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(errorResponse);
48: 	}
49: 	
50: 	@ExceptionHandler(BookingCanceletionException.class)
51: 	public ResponseEntity<ErrorResponse> handleBookingCanceletionException(BookingCanceletionException e){
52: 		ErrorResponse errorResponse = new ErrorResponse("Booking Canceletion Exception", e.getMessage());
53: 		return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(errorResponse);
54: 	}
55: 	
56: 	@ExceptionHandler(MessagingException.class)
57: 	public ResponseEntity<ErrorResponse> handleMessagingException(MessagingException e){
58: 		ErrorResponse errorResponse = new ErrorResponse("Messaging Exception", e.getMessage());
59: 		return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(errorResponse);
60: 	}
61: 	
62: 	@ExceptionHandler(IllegalStateException.class)
63: 	public ResponseEntity<ErrorResponse> handleIllegalStateException(IllegalStateException e){
64: 		ErrorResponse errorResponse = new ErrorResponse("Illegal State Exception", e.getMessage());
65: 		return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(errorResponse);
66: 	}
67: 	
68: 	@ExceptionHandler(MailExceptions.class)
69: 	public ResponseEntity<ErrorResponse> handlMailExceptions(MailExceptions e){
70: 		ErrorResponse errorResponse = new ErrorResponse("Mail Exceptions", e.getMessage());
71: 		return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(errorResponse);
72: 	}
73: 	
74: }
```

### Handler Mapping Summary & "Future-Me" Gotchas
| Exception | HTTP Status | Response Body |
| :--- | :--- | :--- |
| `ObjectNotValidateException` | `400 BAD_REQUEST` | Plain `String` (`e.getErrorMessage().toString()`) |
| `NotFoundException` | `404 NOT_FOUND` | `ErrorResponse` JSON |
| `HttpServerErrorException.InternalServerError` | `500 INTERNAL_SERVER_ERROR` | `ErrorResponse` JSON |
| `NullPointerException` | `500 INTERNAL_SERVER_ERROR` | `ErrorResponse` JSON (`"Null Pointe Exception"`) |
| `BookingCreationException` | `500 INTERNAL_SERVER_ERROR` | `ErrorResponse` JSON |
| `BookingCanceletionException` | `500 INTERNAL_SERVER_ERROR` | `ErrorResponse` JSON |
| `MessagingException` | `500 INTERNAL_SERVER_ERROR` | `ErrorResponse` JSON |
| `IllegalStateException` | `500 INTERNAL_SERVER_ERROR` | `ErrorResponse` JSON |
| `MailExceptions` | `500 INTERNAL_SERVER_ERROR` | `ErrorResponse` JSON |

**Gotchas:**
1. **`IllegalStateException` Mapped to `500` Instead of `400`/`409`**: `BookingServiceImpl.addBooking` throws `IllegalStateException("Cannot book past trips")` and `IllegalStateException("Not enough seats available")`—both return `500 Internal Server Error` to clients instead of `400`/`409`.
2. **Missing Handlers**: There is **no** `@ExceptionHandler(Exception.class)`, **no** `BadCredentialsException` handler (invalid login credentials fall through to `500` or Spring Security error handling), and **no** `RuntimeException` handler (so `PasswordResetServiceImpl`'s `new RuntimeException("User not found...")` / `"Invalid or expired token"` falls through as unhandled `500`).
3. **Wrong `InternalServerError` Class**: Line 7 imports `org.springframework.web.client.HttpServerErrorException.InternalServerError` (a `RestTemplate` client exception), which is never thrown by controllers/services—whereas `AdminController` throws `UsernameNotFoundException` and JPA throws `DataIntegrityViolationException` (e.g., duplicate email), neither of which has a handler here.
