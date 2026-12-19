# Chapter 3: Cross-Cutting Infrastructure, Security, Filtering, Caching, Async & Validation

This chapter documents every infrastructure bean in `com.api.config`, `com.api.cachemanager`, and `com.api.validation`. Together, these classes control HTTP request tracing, stateless JWT authentication, CORS, BCrypt password hashing, async email thread pooling, in-memory cache inspection, and programmatic Bean Validation.

---

## 3.1 `src/main/java/com/api/config/AppConfig.java`

### Why This Exists
Provides shared application-level utility beans (`RestTemplate`) and explicitly marks `@EnableCaching` at the configuration layer.

### Exact File Content
```java
 1: package com.api.config;
 2: 
 3: import org.springframework.cache.annotation.EnableCaching;
 4: import org.springframework.context.annotation.Bean;
 5: import org.springframework.context.annotation.Configuration;
 6: import org.springframework.security.config.Customizer;
 7: import org.springframework.security.config.annotation.web.builders.HttpSecurity;
 8: import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
 9: import org.springframework.security.web.SecurityFilterChain;
10: import org.springframework.web.client.RestTemplate;
11: 
12: @EnableCaching
13: @Configuration
14: public class AppConfig {
15: 	
16: 	@Bean
17: 	public RestTemplate restTemplate() {
18: 		return new RestTemplate();
19: 	}
20: 	
21: }
```

### Line-by-Line Breakdown
- **Lines 6–9**: Unused imports (`Customizer`, `HttpSecurity`, `EnableWebSecurity`, `SecurityFilterChain`) left over before security configuration was separated into `SecurityConfig.java`.
- **Line 12 (`@EnableCaching`)**: Enables Spring's caching proxy advice (duplicates `@EnableCaching` on `ChalooApplication.java`, which is harmless in Spring).
- **Line 13 (`@Configuration`)**: Marks `AppConfig` as a Spring configuration class processed by CGLIB to register `@Bean` methods.
- **Lines 16–19 (`restTemplate()`)**: Registers a default synchronous `RestTemplate` bean for outbound HTTP calls (currently unused by any service/controller, ready for external API integrations such as payment gateways).

---

## 3.2 `src/main/java/com/api/config/AsyncConfig.java`

### Why This Exists
Sending SMTP emails via Gmail (`smtp.gmail.com:587`) takes 1–3 seconds per network round trip. Blocking HTTP controller threads during registration, login, or booking confirmations would degrade API latency. `AsyncConfig` creates a dedicated bounded thread pool named `emailExecutor` so `@Async("emailExecutor")` methods in `MailServiceImpl` execute off the Tomcat request thread.

### Exact File Content
```java
 1: package com.api.config;
 2: 
 3: import java.util.concurrent.Executor;
 4: 
 5: import org.springframework.boot.task.ThreadPoolTaskExecutorBuilder;
 6: import org.springframework.context.annotation.Bean;
 7: import org.springframework.context.annotation.Configuration;
 8: import org.springframework.scheduling.annotation.AsyncConfigurer;
 9: import org.springframework.scheduling.annotation.EnableAsync;
10: import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;
11: 
12: @Configuration
13: @EnableAsync
14: public class AsyncConfig {
15: 
16:     @Bean(name = "emailExecutor")
17:     public Executor getAsyncExecutor() {
18:         ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
19:         executor.setCorePoolSize(2); // min threads
20:         executor.setMaxPoolSize(5); // max threads
21:         executor.setQueueCapacity(100); // queued tasks
22:         executor.setThreadNamePrefix("email-");
23:         executor.initialize();
24:         return executor;
25:     }
26: 
27: }
```

### Line-by-Line Breakdown
- **Lines 5 & 8**: Unused imports (`ThreadPoolTaskExecutorBuilder`, `AsyncConfigurer`).
- **Line 13 (`@EnableAsync`)**: Activates Spring's `@Async` proxy post-processor across the application context.
- **Line 16 (`@Bean(name = "emailExecutor")`)**: Registers the executor bean under the explicit name `"emailExecutor"`, matching `@Async("emailExecutor")` on every method in `MailServiceImpl`.
- **Line 18 (`new ThreadPoolTaskExecutor()`)**: Spring's wrapper around `java.util.concurrent.ThreadPoolExecutor`.
- **Line 19 (`setCorePoolSize(2)`)**: Keeps 2 worker threads alive to handle baseline email bursts immediately.
- **Line 20 (`setMaxPoolSize(5)`)**: Scales up to 5 concurrent email-sending threads **only after** the 100-item queue fills up.
- **Line 21 (`setQueueCapacity(100)`)**: Buffers up to 100 pending email tasks in a `LinkedBlockingQueue`. If more than 105 tasks accumulate, `RejectedExecutionException` (`TaskRejectedException`) will be thrown by the default `AbortPolicy`.
- **Line 22 (`setThreadNamePrefix("email-")`)**: Names worker threads `email-1`, `email-2`, etc., visible in Logback/SLF4J logs.
- **Line 23 (`executor.initialize()`)**: Explicitly initializes the underlying `ThreadPoolExecutor` (Spring also calls `afterPropertiesSet()`, so calling it here makes the bean immediately ready).

---

## 3.3 `src/main/java/com/api/config/SecurityConfig.java`

### Why This Exists
Configures Spring Security 6 for a stateless REST API: disables CSRF (since browsers do not submit cookie-backed sessions), enables CORS for a local frontend on `http://localhost:3000`, exposes public auth/password-reset endpoints, locks `/api/v1/admin/**` to `ADMIN`, activates `@PreAuthorize` method security, injects `JwtFilter` ahead of `UsernamePasswordAuthenticationFilter`, and defines a strength-12 `BCryptPasswordEncoder`.

### Exact File Content
```java
  1: package com.api.config;
  2: 
  3: import java.util.List;
  4: 
  5: import org.springframework.beans.factory.annotation.Autowired;
  6: import org.springframework.context.annotation.Bean;
  7: import org.springframework.context.annotation.Configuration;
  8: import org.springframework.security.authentication.AuthenticationManager;
  9: import org.springframework.security.authentication.AuthenticationProvider;
 10: import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
 11: import org.springframework.security.config.Customizer;
 12: import org.springframework.security.config.annotation.authentication.configuration.AuthenticationConfiguration;
 13: import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
 14: import org.springframework.security.config.annotation.web.builders.HttpSecurity;
 15: import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
 16: import org.springframework.security.config.http.SessionCreationPolicy;
 17: import org.springframework.security.core.userdetails.User;
 18: import org.springframework.security.core.userdetails.UserDetails;
 19: import org.springframework.security.core.userdetails.UserDetailsService;
 20: import org.springframework.security.core.userdetails.UsernameNotFoundException;
 21: import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
 22: import org.springframework.security.crypto.password.NoOpPasswordEncoder;
 23: import org.springframework.security.provisioning.InMemoryUserDetailsManager;
 24: import org.springframework.security.web.SecurityFilterChain;
 25: import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
 26: import org.springframework.web.cors.CorsConfiguration;
 27: import org.springframework.web.cors.CorsConfigurationSource;
 28: import org.springframework.web.cors.UrlBasedCorsConfigurationSource;
 29: 
 30: @Configuration
 31: @EnableMethodSecurity
 32: @EnableWebSecurity
 33: public class SecurityConfig {
 34: 
 35: 	@Autowired
 36: 	private UserDetailsService userDetailsService;
 37: 
 38: 	@Autowired
 39: 	private JwtFilter jwtFilter;
 40: 
 41: 	// This is used to configure security filter chain
 42: 	// We can configure which endpoints are secured and which are not
 43: 	// We can also configure the authentication mechanism here
 44: 	// We can also configure the session management here
 45: 
 46: 	@Bean
 47: 	public SecurityFilterChain setcurityFilterChain(HttpSecurity http) throws Exception {
 48: 		return http
 49: 				.cors(cors -> cors.configurationSource(corsConfigurationSource()))
 50: 				.csrf(Customizer -> Customizer.disable())
 51: 				// This is used to disable csrf
 52: 				.authorizeHttpRequests(request -> request
 53: 						.requestMatchers("/api/v1/user/register", "/api/v1/user/login", 
 54: 								"/api/v1/user/forgot-password", "/api/v1/user/reset-password")
 55: 						.permitAll()
 56: 						.requestMatchers("/api/v1/admin/**").hasRole("ADMIN")
 57: 						.anyRequest().authenticated()) // This is used to configure which endpoints are secured and
 58: 														// which are not
 59: 
 60: 				// .formLogin(Customizer.withDefaults())
 61: 				.httpBasic(Customizer.withDefaults())
 62: 				// This is used to enable form login
 63: 				.sessionManagement(session -> session // We can configure session management here
 64: 						.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
 65: 				.addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class)
 66: 				.build();
 67: 	}
 68: 	
 69: 	@Bean
 70: 	public CorsConfigurationSource corsConfigurationSource() {
 71: 		CorsConfiguration configuration = new CorsConfiguration();
 72: 		configuration.setAllowedOrigins(List.of("http://localhost:3000"));
 73: 		configuration.setAllowedMethods(List.of("GET","POST","PUT","DELETE","OPTIONS"));
 74: 		configuration.setAllowedHeaders(List.of("*"));
 75: 		configuration.setAllowCredentials(true);
 76: 		
 77: 		UrlBasedCorsConfigurationSource source = 
 78: 				new UrlBasedCorsConfigurationSource();
 79: 		
 80: 		 source.registerCorsConfiguration("/**", configuration);
 81: 	     return source;
 82: 	}
 83: 
 84: 	// This is used to authenticate user with database
 85: 	// We need to create a class that implements UserDetailsService
 86: 	// And override loadUserByUsername method
 87: 	@Bean
 88: 	public BCryptPasswordEncoder passwordEncoder() {
 89 		return new BCryptPasswordEncoder(12);
 90: 	}
 91: 
 92: 	@Bean
 93: 	public AuthenticationProvider authenticationProvider() {
 94: 		DaoAuthenticationProvider provider = new DaoAuthenticationProvider();
 95: 		provider.setPasswordEncoder(passwordEncoder());
 96: 		provider.setUserDetailsService(userDetailsService);
 97: 		return provider;
 98: 	}
 99: 
100: 	// This is used to authenticate user with in-memory authentication
101: 	// We can create users and roles here
102: 	@Bean
103: 	public AuthenticationManager authenticationManager(AuthenticationConfiguration config)
104: 			throws Exception {
105: 		return config.getAuthenticationManager();
106: 	}
107: }
```

### Line-by-Line Breakdown
- **Lines 17–23**: Unused tutorial imports (`User`, `UserDetails`, `UsernameNotFoundException`, `NoOpPasswordEncoder`, `InMemoryUserDetailsManager`).
- **Line 30 (`@Configuration`)**: Spring configuration class.
- **Line 31 (`@EnableMethodSecurity`)**: Enables `@PreAuthorize(...)` annotations on controller methods (`TripController`, `BookingController`, `CarController`, `PaymentController`, `ReviewController`, `UserController`).
- **Line 32 (`@EnableWebSecurity`)**: Registers the Spring Security filter chain.
- **Lines 35–39**: Injects `MyUserDetailsService` (as `UserDetailsService`) and `JwtFilter`.
- **Lines 46–67 (`setcurityFilterChain`, note typo in bean method name)**:
  - **Line 49**: Applies `corsConfigurationSource()`.
  - **Line 50**: Disables CSRF protection—standard for stateless Bearer-token REST APIs.
  - **Lines 52–57**:
    - Whitelists `/api/v1/user/register`, `/api/v1/user/login`, `/api/v1/user/forgot-password`, and `/api/v1/user/reset-password` with `.permitAll()`.
    - Restricts `/api/v1/admin/**` to `.hasRole("ADMIN")` (which checks for authority `"ROLE_ADMIN"`).
    - Requires `.authenticated()` for all other URLs (including `/api/v1/trip/search`, `/api/v1/cache/**`, and `/actuator/**`).
  - **Line 61 (`.httpBasic(Customizer.withDefaults())`)**: Also permits HTTP Basic authentication (`Authorization: Basic ...`) in addition to JWT Bearer tokens.
  - **Lines 63–64 (`SessionCreationPolicy.STATELESS`)**: Instructs Spring Security never to create or read an `HttpSession`.
  - **Line 65 (`.addFilterBefore(jwtFilter, UsernamePasswordAuthenticationFilter.class)`)**: Runs `JwtFilter` on every request before Spring's username/password form filter.
- **Lines 69–82 (`corsConfigurationSource`)**: Allows a React/Next/Vite frontend at `http://localhost:3000` to send `GET`, `POST`, `PUT`, `DELETE`, `OPTIONS` requests with any headers and credentials (`Authorization` header / cookies).
- **Lines 87–90 (`passwordEncoder`)**: Creates a `BCryptPasswordEncoder` with cost factor **12** ($2^{12} = 4096$ key expansion rounds). Shared by `DaoAuthenticationProvider` and `PasswordResetServiceImpl` (note: `UserController` constructs `new BCryptPasswordEncoder(12)` directly instead of injecting this bean).
- **Lines 92–98 (`authenticationProvider`)**: Wires `MyUserDetailsService` and `BCryptPasswordEncoder(12)` into `DaoAuthenticationProvider`.
- **Lines 102–106 (`authenticationManager`)**: Exposes Spring Security's `AuthenticationManager` so `UserServiceImpl.verifyUser()` can authenticate `LoginUserDTO` credentials on login.

### "Future-Me" Gotchas
1. **`hasRole("ADMIN")` Expects `"ROLE_ADMIN"`**: Because `UserPrinciple.getAuthorities()` returns `new SimpleGrantedAuthority(user.getRole())` verbatim without prepending `"ROLE_"`, any user registered with `"ADMIN"` instead of `"ROLE_ADMIN"` will fail `/api/v1/admin/**` and `@PreAuthorize` checks with HTTP `403 Forbidden`.
2. **`/api/v1/trip/search` & `/actuator/**` Require Auth**: Unlike what the project `README.md` implies, `.anyRequest().authenticated()` requires a valid JWT even for `/api/v1/trip/search` and `/actuator/health`.
3. **CORS Origin Hardcoded**: Only `http://localhost:3000` is allowed. Deploying a frontend on another domain or port (e.g., `5173` or `https://app.chaloo.com`) requires updating line 72.

---

## 3.4 `src/main/java/com/api/config/JwtFilter.java`

### Why This Exists
Intercepts every incoming HTTP request once (`OncePerRequestFilter`), inspects the `Authorization: Bearer <jwt>` header, validates the token against `JwtService` and `MyUserDetailsService`, and populates `SecurityContextHolder` so downstream authorization checks know who the caller is and what roles they hold.

### Exact File Content
```java
 1: package com.api.config;
 2: 
 3: import java.io.IOException;
 4: import org.slf4j.Logger;
 5: import org.slf4j.LoggerFactory;
 6: import org.springframework.beans.factory.annotation.Autowired;
 7: import org.springframework.context.ApplicationContext;
 8: import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
 9: import org.springframework.security.core.context.SecurityContextHolder;
10: import org.springframework.security.core.userdetails.UserDetails;
11: import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
12: import org.springframework.stereotype.Component;
13: import org.springframework.web.filter.OncePerRequestFilter;
14: import com.api.authservice.impl.JwtService;
15: import com.api.authservice.impl.MyUserDetailsService;
16: import jakarta.servlet.FilterChain;
17: import jakarta.servlet.ServletException;
18: import jakarta.servlet.http.HttpServletRequest;
19: import jakarta.servlet.http.HttpServletResponse;
20: 
21: @Component
22: public class JwtFilter extends OncePerRequestFilter {
23: 
24: 	@Autowired
25: 	private JwtService jwtService;
26: 
27: 	@Autowired
28: 	private ApplicationContext context;
29: 
30: 	  private Logger logger = LoggerFactory.getLogger(JwtFilter.class);
31: 	
32: 	@Override
33: 	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
34: 			throws ServletException, IOException {
35: 		logger.info("Inside doFilterInternal method of JwtFilter");
36: 		String token = null;
37: 		String username = null;
38: 		
39: 		if("OPTIONS".equalsIgnoreCase(request.getMethod())){
40: 			filterChain.doFilter(request, response);
41: 			return;
42: 		}
43: 		
44: 		String authHeader = request.getHeader("Authorization");
45: 		
46: 		logger.info("AuthHeader: "+authHeader);
47: 		
48: 		if (authHeader != null && authHeader.startsWith("Bearer ")) {
49: 			logger.info("Check auth Header and Bearer: "+ token);
50: 			token = authHeader.substring(7);
51: 			logger.info("token: "+token);
52: 			username = jwtService.extractUsername(token);
53: 			logger.info("Extract username from token");
54: 		}
55: 
56: 		if (username != null && SecurityContextHolder.getContext().getAuthentication() == null) {
57: 			UserDetails userDetails = context
58: 					.getBean(MyUserDetailsService.class).loadUserByUsername(username);
59: 				logger.info("Load user name");
60: 
61: 			if (jwtService.validateToken(token, userDetails)) {
62: 				logger.info("Token is valid, setting authentication in context");
63: 				UsernamePasswordAuthenticationToken authToken = new UsernamePasswordAuthenticationToken(userDetails,
64: 						null, userDetails.getAuthorities());
65: 				logger.info("Authentication Token: " + authToken);
66: 				authToken.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
67: 				SecurityContextHolder.getContext().setAuthentication(authToken);
68: 			}
69: 		}
70: 		filterChain.doFilter(request, response);
71: 		logger.info("Exit from doFilterInternal method of JwtFilter");
72: 	}
73: 
74: }
```

### Line-by-Line Breakdown
- **Line 21 (`@Component`)**: Registers `JwtFilter` as a Spring bean. *(Note: because it is a `@Component` AND a `Filter`, Spring Boot also auto-registers it as a servlet filter outside the Security filter chain unless disabled—meaning `doFilterInternal` is protected from running twice by `OncePerRequestFilter`.)*
- **Lines 24–28**: Injects `JwtService` and `ApplicationContext` (pulling `MyUserDetailsService` lazily via `context.getBean(...)` avoids a circular dependency between `SecurityConfig` -> `JwtFilter` -> `MyUserDetailsService` -> `SecurityConfig`).
- **Lines 39–42**: Short-circuits CORS preflight `OPTIONS` requests without attempting JWT parsing.
- **Lines 44–54**: Reads the `Authorization` header. If it starts with `"Bearer "`, strips the 7-character prefix and calls `jwtService.extractUsername(token)` (which also verifies the HMAC-SHA256 signature).
- **Lines 56–69**: If `username` was extracted and no authentication exists yet in `SecurityContextHolder`:
  - Loads `UserDetails` (`UserPrinciple`) from MySQL via `MyUserDetailsService`.
  - Validates token subject & expiration (`jwtService.validateToken`).
  - Constructs a `UsernamePasswordAuthenticationToken` with `userDetails` and `userDetails.getAuthorities()`, attaches request metadata (`WebAuthenticationDetailsSource`), and stores it in `SecurityContextHolder`.
- **Line 70**: Continues the Spring Security filter chain.

### "Future-Me" Gotchas
1. **Unhandled Expired / Malformed JWT Exceptions**: `jwtService.extractUsername(token)` calls JJWT's `parseSignedClaims(token)`, which throws `ExpiredJwtException`, `SignatureException`, or `MalformedJwtException` inside the servlet filter—**before** `DispatcherServlet` and `@RestControllerAdvice` (`GlobalExceptionHandler`) are reached! Clients sending an invalid/expired token receive an unhandled `500` servlet error rather than `401 Unauthorized`.
2. **Sensitive Token Logging**: Lines 46 & 51 log the raw `Authorization` header and full JWT string at `INFO` level. Also line 49 logs `token` before line 50 assigns it (`null`).

---

## 3.5 `src/main/java/com/api/config/UniqueIdFilter.java`

### Why This Exists
Provides end-to-end request observability and database auditing. Every HTTP request gets a `transactionId` and `correlationId` (read from headers or generated as 32-char UUIDs), stores them in SLF4J `MDC`, captures request/response payloads using Spring's caching wrappers, and persists an `APILogs` row in MySQL.

### Exact File Content
```java
 1: package com.api.config;
 2: 
 3: import java.io.IOException;
 4: import java.io.UnsupportedEncodingException;
 5: import java.util.UUID;
 6: 
 7: import org.aspectj.internal.lang.annotation.ajcDeclareAnnotation;
 8: import org.slf4j.Logger;
 9: import org.slf4j.LoggerFactory;
10: import org.slf4j.MDC;
11: import org.springframework.beans.factory.annotation.Autowired;
12: import org.springframework.stereotype.Component;
13: import org.springframework.util.StringUtils;
14: import org.springframework.web.filter.OncePerRequestFilter;
15: import org.springframework.web.util.ContentCachingRequestWrapper;
16: import org.springframework.web.util.ContentCachingResponseWrapper;
17: 
18: import com.api.service.impl.APILogsServiceImpl;
19: 
20: import jakarta.servlet.FilterChain;
21: import jakarta.servlet.ServletException;
22: import jakarta.servlet.http.HttpServletRequest;
23: import jakarta.servlet.http.HttpServletResponse;
24: 
25: @Component
26: public class UniqueIdFilter extends OncePerRequestFilter {
27: 
28: 	private static final String TRANSACTION_ID = "transactionId";
29: 	private static final String CONVERSATION_ID = "correlationId";
30: 
31: 	@Autowired
32: 	private APILogsServiceImpl apiLogsServiceImpl;
33: 
34: 	private Logger log = LoggerFactory.getLogger(UniqueIdFilter.class);
35: 
36: 	@Override
37: 	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
38: 			throws ServletException, IOException {
39: 
40: 		String transactionId = request.getHeader(TRANSACTION_ID);
41: 		if (!StringUtils.hasText(transactionId)) {
42: 			transactionId = UUID.randomUUID().toString().replace("-", "");
43: 		}
44: 
45: 		String conversationId = request.getHeader(CONVERSATION_ID);
46: 		if (!StringUtils.hasText(conversationId)) {
47: 			conversationId = UUID.randomUUID().toString().replace("-", "");
48: 		}
49: 
50: 		ContentCachingRequestWrapper wrappedRequest = new ContentCachingRequestWrapper(request, 100);
51: 		ContentCachingResponseWrapper wrappedResponse = new ContentCachingResponseWrapper(response);
52: 
53: 		MDC.put(TRANSACTION_ID, transactionId);
54: 		MDC.put(CONVERSATION_ID, conversationId);
55: 
56: 		try {
57: 			long startTime = System.currentTimeMillis();
58: 			filterChain.doFilter(wrappedRequest, wrappedResponse);
59: 
60: 			String requestBody = getStringValue(wrappedRequest.getContentAsByteArray(), request.getCharacterEncoding());
61: 			String responseBody = getStringValue(wrappedResponse.getContentAsByteArray(),
62: 					response.getCharacterEncoding());
63: 
64: 			log.info("URL: {}, METHOD: {}, STATUS: {}, REQUEST: {}, RESPONSE: {}",
65: 					startTime, request.getRequestURI(), request.getMethod(),
66: 					response.getStatus(), requestBody, responseBody);
67: 
68: 			apiLogsServiceImpl.addLogs(transactionId, conversationId,
69: 					request.getRequestURI(), response.getStatus(),
70: 					requestBody, responseBody);
71: 
72: 			wrappedResponse.copyBodyToResponse();
73: 		} finally {
74: 			MDC.clear();
75: 		}
76: 	}
77: 
78: 	public String getStringValue(byte[] contentAsByteArray, String characterEncoding) {
79: 		// TODO Auto-generated method stub
80: 		try {
81: 			return new String(contentAsByteArray, 0, contentAsByteArray.length, characterEncoding);
82: 		} catch (UnsupportedEncodingException e) {
83: 			// TODO Auto-generated catch block
84: 			e.printStackTrace();
85: 		}
86: 		return "";
87: 	}
88: }
```

### Line-by-Line Breakdown
- **Line 7**: Unused AspectJ internal import (`ajcDeclareAnnotation`).
- **Lines 28–29**: Defines header/MDC keys `"transactionId"` and `"correlationId"`.
- **Lines 40–48**: Reads incoming `transactionId` and `correlationId` HTTP headers; generates dashless UUIDs if missing.
- **Lines 50–51**: Wraps `request` (with a **100-byte** cache limit!) and `response` so bodies can be read after `filterChain.doFilter` completes.
- **Lines 53–54 & 74**: Puts IDs into SLF4J `MDC` before request execution and clears `MDC` in `finally` to prevent thread-pool contamination.
- **Lines 57–72**:
  - Executes the filter chain (`filterChain.doFilter`).
  - Extracts cached request and response byte arrays into `String`.
  - Logs request/response summary and saves an `APILogs` entity via `apiLogsServiceImpl.addLogs(...)`.
  - Calls **`wrappedResponse.copyBodyToResponse()`**—mandatory when using `ContentCachingResponseWrapper`, otherwise the HTTP client receives an empty response body!

### "Future-Me" Gotchas
1. **100-Byte Request Limit**: `new ContentCachingRequestWrapper(request, 100)` truncates logged request bodies at 100 bytes (and `APILogs.request` is `VARCHAR(255)`—if `requestBody` is > 255 bytes or if a full password is inside `/register` or `/login` JSON, **raw plaintext passwords can be written to `apilogs`**!).
2. **SLF4J Placeholder Mismatch (Lines 64–66)**: Format string has 5 `{}` placeholders (`URL`, `METHOD`, `STATUS`, `REQUEST`, `RESPONSE`), but passes **6** arguments starting with `startTime`! Consequently, `URL:` prints `startTime` (epoch ms), `METHOD:` prints the URI, `STATUS:` prints the HTTP method, `REQUEST:` prints status code, `RESPONSE:` prints `requestBody`, and `responseBody` is dropped from the console log!
3. **`APILogs` DB Failure Breaks Response Delivery**: `wrappedResponse.copyBodyToResponse()` is on line 72 *after* `apiLogsServiceImpl.addLogs(...)`. If MySQL throws an error saving `APILogs` (e.g., `requestBody` > 255 chars), `copyBodyToResponse()` never runs and the client gets a 500 error even if the business endpoint succeeded!
4. **Null `characterEncoding`**: If a request/response has `getCharacterEncoding() == null` (or if `getContentAsByteArray()` is empty on `GET`), `new String(..., null)` throws `NullPointerException`.

---

## 3.6 `src/main/java/com/api/cachemanager/CacheInspector.java`

### Why This Exists
Spring Boot's default `ConcurrentMapCacheManager` stores cached entities in memory without a built-in CLI/UI viewer. `CacheInspector` exposes a service to inspect the live `ConcurrentHashMap` contents of any named cache (`users`, `cars`, `trips`, `bookings`, `payments`, `reviews`) via `/api/v1/cache/{cache}`.

### Exact File Content
```java
 1: package com.api.cachemanager;
 2: 
 3: import java.util.Objects;
 4: 
 5: import org.slf4j.Logger;
 6: import org.slf4j.LoggerFactory;
 7: import org.springframework.cache.Cache;
 8: import org.springframework.cache.CacheManager;
 9: import org.springframework.stereotype.Service;
10: 
11: @Service
12: public class CacheInspector {
13: 
14: 	private CacheManager cacheManager;
15: 		
16: 	private Logger log = LoggerFactory.getLogger(CacheInspector.class);
17: 	
18: 	public CacheInspector(CacheManager cacheManager) {
19: 		this.cacheManager = cacheManager;
20: 	}   
21: 
22: 	public String printCacheContent(String cacheName) {
23: 		Cache cache = cacheManager.getCache(cacheName);
24: 		if (cache != null) {
25: 			log.info("Cache Contents: "+ Objects.requireNonNull(cache.getNativeCache().toString()));
26: 			return Objects.requireNonNull(cache.getNativeCache().toString());
27: 		} else {
28: 			log.info("No Such Cache Found: " + cacheName);
29: 			return ("No Such Cache Found: " + cacheName);
30: 		}
31: 	}
32: }
```

### Line-by-Line Breakdown
- **Lines 18–20**: Constructor-injects Spring's auto-configured `CacheManager`.
- **Lines 22–31 (`printCacheContent`)**: Calls `cacheManager.getCache(cacheName)`—note that with `ConcurrentMapCacheManager` in dynamic mode, `getCache(unknownName)` **lazily creates an empty cache** instead of returning `null`, so the `else` branch rarely triggers unless dynamic cache creation is disabled or a cache provider like Redis is configured!

---

## 3.7 `src/main/java/com/api/validation/ObjectValidator.java`

### Why This Exists
Several service methods accept raw `@Entity` objects (`User`, `Trip`) or `record` DTOs (`BookDTO`, `CarDTO`, `PaymentDTO`, `ReviewDTO`, `LoginUserDTO`) without `@Valid` on every controller parameter. `ObjectValidator<T>` provides a reusable programmatic Jakarta Bean Validation helper that throws `ObjectNotValidateException` (caught by `GlobalExceptionHandler` -> HTTP `400 Bad Request`).

### Exact File Content
```java
 1: package com.api.validation;
 2: 
 3: import java.util.Set;
 4: import java.util.stream.Collectors;
 5: 
 6: import org.slf4j.Logger;
 7: import org.slf4j.LoggerFactory;
 8: import org.springframework.stereotype.Component;
 9: import com.api.customeexceptions.ObjectNotValidateException;
10: import com.api.model.User;
11: import jakarta.validation.ConstraintViolation;
12: import jakarta.validation.Validation;
13: import jakarta.validation.Validator;
14: import jakarta.validation.ValidatorFactory;
15: import jakarta.validation.constraints.Email;
16: 
17: @Component
18: public class ObjectValidator<T> {
19: 
20: 	private final ValidatorFactory factory = 
21: 			Validation.buildDefaultValidatorFactory();
22: 	private final Validator validator = factory.getValidator();
23: 	
24: 	private Logger logger = LoggerFactory.getLogger(ObjectValidator.class);
25: 	
26: 	public void validate(T objectToValidate) {
27: 		logger.info("Inside ObjectValidator.validate()");
28: 		logger.info("Validating object: {}", objectToValidate);
29: 		Set<ConstraintViolation<T>> violations = validator.validate(objectToValidate);
30: 		if(!violations.isEmpty()) {
31: 			logger.info("Get violations: {}", violations);
32: 			var errorMessage = violations
33: 					.stream()
34: 					.map(ConstraintViolation::getMessage) 
35: 					.collect(Collectors.toSet());
36: 			throw new ObjectNotValidateException(errorMessage);
37: 		}
38: 	}
39: 
40: }
```

### Line-by-Line Breakdown
- **Lines 10 & 15**: Unused imports (`User`, `Email`).
- **Lines 17–18 (`@Component public class ObjectValidator<T>`)**: Registered as a single generic Spring singleton bean (despite type parameter `<T>`, Spring injects the raw singleton instance into `UserServiceImpl`, `BookingServiceImpl`, `CarServiceImpl`, `PaymentServiceImpl`, `ReviewServiceImpl`, `TripServiceImpl`, `ReviewController`).
- **Lines 20–22**: Builds a Hibernate Validator `ValidatorFactory` and extracts a thread-safe `Validator` instance once at bean construction.
- **Lines 26–38 (`validate`)**: Runs `validator.validate(objectToValidate)`. If any Jakarta constraint annotations (`@NotNull`, `@NotEmpty`, `@Email`, etc.) fail, maps each violation's message into a `Set<String>` and throws `ObjectNotValidateException`.
