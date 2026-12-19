# Chapter 2: Bootstrapping, Profiles, Secrets & Logging

This chapter covers the application entry point (`ChalooApplication.java`), Spring Boot's profile-driven configuration files (`application.properties`, `application-dev.properties`, `application-prod.properties`), and the Logback logging specification (`logback.xml`).

---

## 2.1 `src/main/java/com/api/ChalooApplication.java`

### Why This Exists
`ChalooApplication` is the Spring Boot entry point. Beyond `@SpringBootApplication` component scanning and auto-configuration, it performs two critical roles:
1. Loads `.env` into JVM `System` properties **before** `SpringApplication.run(...)` initializes the `Environment`, allowing `${DATABASE_URL}`, `${DB_USERNAME}`, `${DB_PASSWORD}`, `${JWT_SECRET}`, `${EMAIL_USERNAME}`, and `${EMAIL_PASSWORD}` placeholders in `application-*.properties` to resolve automatically in local development.
2. Enables Spring's scheduled task runner (`@EnableScheduling`) for 30-minute trip reminder cron jobs and Spring's annotation-driven cache abstraction (`@EnableCaching`).

### Exact File Content
```java
 1: package com.api;
 2: 
 3: import io.github.cdimascio.dotenv.Dotenv;
 4: import org.springframework.boot.SpringApplication;
 5: import org.springframework.boot.autoconfigure.SpringBootApplication;
 6: 
 7: import org.springframework.cache.annotation.EnableCaching;
 8: import org.springframework.scheduling.annotation.EnableScheduling;
 9: 
10: @EnableScheduling
11: @EnableCaching
12: @SpringBootApplication
13: public class ChalooApplication {
14: 
15: 	public static void main(String[] args) {
16: 		Dotenv dotenv = Dotenv.configure()
17: 				.directory("./")
18: 				.ignoreIfMalformed()
19: 				.ignoreIfMissing()
20: 				.load();
21: 
22: 		dotenv.entries().forEach(entry -> {
23: 			System.setProperty(entry.getKey(), entry.getValue());
24: 		});
25: 
26: 		SpringApplication.run(ChalooApplication.class, args);
27: 	}
28: 
29: }
```

### Line-by-Line Breakdown
- **Line 1 (`package com.api;`)**: Root package of the application. Every sub-package (`com.api.config`, `com.api.controller`, `com.api.service`, `com.api.repository`, `com.api.model`, `com.api.mail`, etc.) lives beneath `com.api` so `@SpringBootApplication`'s default `@ComponentScan` discovers all beans, JPA `@Entity` classes, and Spring Data repositories automatically.
- **Lines 3–8**: Imports `Dotenv`, `SpringApplication`, `@SpringBootApplication`, `@EnableCaching`, and `@EnableScheduling`.
- **Line 10 (`@EnableScheduling`)**: Activates Spring's background `ScheduledAnnotationBeanPostProcessor`, which scans beans for `@Scheduled` methods—specifically `EmailScheduling.sendTripReminderToDriver()` and `EmailScheduling.sendBookedTripReminderToPassenger()`.
- **Line 11 (`@EnableCaching`)**: Enables Spring's proxy-based caching (`@Cacheable`, `@CachePut`, `@CacheEvict`). *Note: `AppConfig` also has `@EnableCaching`, which is redundant.*
- **Line 12 (`@SpringBootApplication`)**: Composite annotation combining `@SpringBootConfiguration`, `@EnableAutoConfiguration`, and `@ComponentScan("com.api")`.
- **Lines 16–20 (`Dotenv.configure()...load()`)**:
  - `.directory("./")`: Looks for `.env` in the process working directory.
  - `.ignoreIfMalformed()`: Prevents startup crash if a `.env` line has syntax issues.
  - `.ignoreIfMissing()`: Crucial for production/CI/Docker where `.env` does not exist and real OS environment variables are injected instead.
- **Lines 22–24 (`System.setProperty(...)`)**: Copies every key/value pair from `.env` into JVM system properties. Because Spring Boot's `PropertySourcesPlaceholderConfigurer` checks `System.getProperties()` at higher priority than `application.properties`, `${...}` placeholders resolve seamlessly.
- **Line 26 (`SpringApplication.run(ChalooApplication.class, args)`)**: Boots the Spring `ApplicationContext`, Hibernate/HikariCP, Security filter chain, and embedded Tomcat on port `8085`.

### Runtime Flow & "Future-Me" Gotchas
1. **`.env` Overrides OS Env?**: No—actually `System.setProperty` sets JVM system properties, which in Spring Boot have **higher** precedence than OS environment variables (`systemEnvironment`). If both `.env` and OS env define `DATABASE_URL`, `.env` wins!
2. **Overwriting `.env` Entries**: If `.env` does not exist (e.g., running tests in CI or production), `.ignoreIfMissing()` prevents errors, *but* `application-prod.properties` still requires `DATABASE_URL`, `DB_USERNAME`, `DB_PASSWORD`, `JWT_SECRET`, `EMAIL_USERNAME`, `EMAIL_PASSWORD` to exist in the environment—otherwise Spring Boot fails to resolve `${...}` placeholders during startup!

---

## 2.2 `src/main/resources/application.properties`

### Why This Exists
Acts as the base Spring Boot configuration file loaded for every run, setting the application name, HTTP server port (`8085`), and the active Spring profile (`prod`), while keeping legacy commented-out inline properties for reference.

### Exact File Content
```properties
 1: spring.application.name=Chaloo
 2: server.port=8085
 3: spring.profiles.active= prod
 4: 
 5: #spring.datasource.url=${DATABASE_URL}
 6: #spring.datasource.driver-class-name=com.mysql.cj.jdbc.Driver
 7: #spring.datasource.username=${DB_USERNAME}
 8: #spring.datasource.password=${DB_PASSWORD}
 9: #spring.jpa.hibernate.ddl-auto=update
10: #spring.jpa.show-sql=true
11: #spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.MySQLDialect
12: #
13: ##spring.security.oauth2.client.registration.google.client-id=${GOOGLE_CLIENT_ID}
14: ##spring.security.oauth2.client.registration.google.client-secret=${GOOGLE_CLIENT_SECRET}
15: ##
16: ##spring.security.oauth2.client.registration.github.client-id=${GITHUB_CLIENT_ID}
17: ##spring.security.oauth2.client.registration.github.client-secret=${GITHUB_CLIENT_SECRET}
18: #
19: #logging.level.org.hibernate.SQL=DEBUG
20: #logging.level.org.hibernate.type.descriptor.sql.BasicBinder=trace
21: #jwt.secret=${JWT_SECRET}
22: #
23: #spring.mail.host=smtp.gmail.com
24: #spring.mail.port=587
25: #spring.mail.username=${EMAIL_USERNAME}
26: #spring.mail.password=${EMAIL_PASSWORD}
27: #spring.mail.properties.mail.smtp.auth=true
28: #spring.mail.properties.mail.smtp.starttls.enable=true
29: #spring.thymeleaf.cache=false
30: #
31: ##spring.mail.properties.mail.debug=true
32: ##logging.level.org.springframework.mail=DEBUG
33: ##logging.level.org.apache.commons.mail=DEBUG
34: #
35: #spring.artemis.mode=native
36: #spring.artemis.broker-url= tcp://localhost:63010
37: #spring.artemis.user=admin
38: #spring.artemis.password=admin
39: #
40: #spring.jms.template.default-destination= email_queue
```

### Line-by-Line Breakdown
- **Line 1 (`spring.application.name=Chaloo`)**: Sets the logical Spring application name (used in Actuator, logs, and Micrometer/management metadata).
- **Line 2 (`server.port=8085`)**: Overrides Tomcat's default port `8080` to **`8085`**. This matches `chalooAPIs.yml` (`http://localhost:8085`) and `MailServiceImpl.sendForgotPasswordEmail` (`http://localhost:8085/api/v1/user/reset-password`).
- **Line 3 (`spring.profiles.active= prod`)**: Activates the `prod` profile (`application-prod.properties`) by default unless overridden via `-Dspring.profiles.active=dev` or `SPRING_PROFILES_ACTIVE=dev`. *(Note the leading space before `prod`; Spring trims property values, so it resolves cleanly to `prod`.)*
- **Lines 5–40 (Commented out)**: Original single-file properties later extracted into `application-dev.properties` and `application-prod.properties`.

---

## 2.3 `src/main/resources/application-dev.properties`

### Why This Exists
Provides verbose debugging settings (Hibernate SQL logging, JavaMail SMTP wire debug logs) when running with the `dev` profile (`--spring.profiles.active=dev`).

### Exact File Content
```properties
 1: spring.datasource.url=${DATABASE_URL}
 2: spring.datasource.driver-class-name=com.mysql.cj.jdbc.Driver
 3: spring.datasource.username=${DB_USERNAME}
 4: spring.datasource.password=${DB_PASSWORD}
 5: spring.jpa.hibernate.ddl-auto=update
 6: spring.jpa.show-sql=true
 7: spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.MySQLDialect
 8: 
 9: #spring.security.oauth2.client.registration.google.client-id=${GOOGLE_CLIENT_ID}
10: #spring.security.oauth2.client.registration.google.client-secret=${GOOGLE_CLIENT_SECRET}
11: 
12: #spring.security.oauth2.client.registration.github.client-id=${GITHUB_CLIENT_ID}
13: #spring.security.oauth2.client.registration.github.client-secret=${GITHUB_CLIENT_SECRET}
14: 
15: logging.level.org.hibernate.SQL=DEBUG
16: logging.level.org.hibernate.type.descriptor.sql.BasicBinder=trace
17: jwt.secret=${JWT_SECRET}
18: 
19: spring.mail.host=smtp.gmail.com
20: spring.mail.port=587
21: spring.mail.username=${EMAIL_USERNAME}
22: spring.mail.password=${EMAIL_PASSWORD}
23: spring.mail.properties.mail.smtp.auth=true
24: spring.mail.properties.mail.smtp.starttls.enable=true
25: spring.thymeleaf.cache=false
26: 
27: spring.mail.properties.mail.debug=true
28: logging.level.org.springframework.mail=DEBUG
29: logging.level.org.apache.commons.mail=DEBUG
30: 
31: spring.artemis.mode=native
32: spring.artemis.broker-url= tcp://localhost:63010
33: spring.artemis.user=admin
34: spring.artemis.password=admin
35: 
36: spring.jms.template.default-destination= email_queue
```

### Line-by-Line Breakdown
- **Lines 1–4**: Configures HikariCP/JDBC connection to MySQL using `DATABASE_URL`, `DB_USERNAME`, and `DB_PASSWORD` from `.env`/environment, using `com.mysql.cj.jdbc.Driver`.
- **Line 5 (`spring.jpa.hibernate.ddl-auto=update`)**: Automatically creates or alters MySQL tables on startup to match `@Entity` classes (`users`, `cars`, `trips`, `bookings`, `payments`, `reviews`, `password_reset_tokens`, `apilogs`).
- **Line 6 (`spring.jpa.show-sql=true`)**: Prints generated SQL statements to `stdout`.
- **Line 7 (`spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.MySQLDialect`)**: Ensures Hibernate generates MySQL-compatible DDL and SQL.
- **Lines 9–13 (Commented out)**: Planned Google and GitHub OAuth2 client registrations.
- **Lines 15–16**: Enables Hibernate SQL debug logging and parameter binding trace logging (note: in Hibernate 6 / Spring Boot 3.x, parameter binding moved to `org.hibernate.orm.jdbc.bind=trace`, so `BasicBinder` is a Hibernate 5 leftover).
- **Line 17 (`jwt.secret=${JWT_SECRET}`)**: Requires `JWT_SECRET` to be present in the environment—even though `JwtService` does not currently inject `@Value("${jwt.secret}")`!
- **Lines 19–24**: Configures `JavaMailSender` for Gmail SMTP on port `587` with SMTP authentication (`mail.smtp.auth=true`) and TLS upgrade (`mail.smtp.starttls.enable=true`).
- **Line 25 (`spring.thymeleaf.cache=false`)**: Disables Thymeleaf template caching so HTML template edits reflect immediately without restarting.
- **Lines 27–29**: Enables full Jakarta Mail SMTP protocol handshake logging (`mail.debug=true`) and Spring/Apache mail debug logs.
- **Lines 31–36**: Artemis JMS broker configuration (`tcp://localhost:63010`, `admin`/`admin`, queue `email_queue`). Currently inert because `spring-boot-starter-artemis` and `EmailMessageProducer`/`Consumer` are commented out.

---

## 2.4 `src/main/resources/application-prod.properties`

### Why This Exists
The active default profile (`spring.profiles.active= prod` in `application.properties`). Disables verbose Hibernate `SQL=DEBUG` and `mail.debug=true` SMTP wire dumps compared to `dev`.

### Exact File Content
```properties
 1: spring.datasource.url=${DATABASE_URL}
 2: spring.datasource.driver-class-name=com.mysql.cj.jdbc.Driver
 3: spring.datasource.username=${DB_USERNAME}
 4: spring.datasource.password=${DB_PASSWORD}
 5: spring.jpa.hibernate.ddl-auto=update
 6: spring.jpa.show-sql=true
 7: spring.jpa.properties.hibernate.dialect=org.hibernate.dialect.MySQLDialect
 8: 
 9: logging.level.org.hibernate.type.descriptor.sql.BasicBinder=trace
10: jwt.secret=${JWT_SECRET}
11: 
12: spring.mail.host=smtp.gmail.com
13: spring.mail.port=587
14: spring.mail.username=${EMAIL_USERNAME}
15: spring.mail.password=${EMAIL_PASSWORD}
16: spring.mail.properties.mail.smtp.auth=true
17: spring.mail.properties.mail.smtp.starttls.enable=true
18: spring.thymeleaf.cache=false
19: 
20: spring.artemis.mode=native
21: spring.artemis.broker-url= tcp://localhost:63010
22: spring.artemis.user=admin
23: spring.artemis.password=admin
24: 
25: spring.jms.template.default-destination= email_queue
```

### "Future-Me" Gotchas
1. **`ddl-auto=update` in `prod`**: `application-prod.properties` still sets `spring.jpa.hibernate.ddl-auto=update`, `spring.jpa.show-sql=true`, and `spring.thymeleaf.cache=false`. For real production hardening, switch to `validate` (with Flyway/Liquibase migrations), `show-sql=false`, and `thymeleaf.cache=true`.
2. **Unbound `jwt.secret=${JWT_SECRET}`**: Missing `JWT_SECRET` in `.env` or environment variables will still crash startup during placeholder resolution, even though `JwtService` generates an ephemeral key in its constructor.
3. **`@SpringBootTest` Profile Trap**: `ChalooApplicationTests` and `EmailNotificationIntegrationTest` load the full Spring context using `application.properties` (`prod` profile), so running `mvn test` requires a reachable MySQL instance and all 6 environment variables unless overridden with a test profile or H2!

---

## 2.5 `src/main/resources/logback.xml`

### Why This Exists
Configures Logback's console appender format so every log line includes a timestamp, method name, padded severity level, and log message.

### Exact File Content
```xml
 1: <configuration>
 2: 	
 3: 	<appender name="MyconsoleAppender" class="ch.qos.logback.core.ConsoleAppender">
 4:         <encoder>
 5:             <pattern>
 6:            		 %d{yyyy-MM-dd HH:mm:ss} - %M - %-5level - %msg%n
 7:             </pattern>
 8:         </encoder>
 9: 	</appender>
10: 	
11: 	<root level="INFO">
12: 		<appender-ref ref="MyconsoleAppender"></appender-ref>
13: 	</root>
14: 	
15: </configuration>
```

### Line-by-Line Breakdown
- **Line 1 (`<configuration>`)**: Root Logback configuration element.
- **Line 3 (`<appender name="MyconsoleAppender" class="ch.qos.logback.core.ConsoleAppender">`)**: Writes formatted log events to `System.out`.
- **Lines 4–8 (`<encoder><pattern>`)**:
  - `%d{yyyy-MM-dd HH:mm:ss}`: Local date-time to the second.
  - `%M`: Caller Java method name (note: computing `%M` inspects stack frames on every log call, adding slight overhead).
  - `%-5level`: Left-aligned 5-character log level (`INFO `, `WARN `, `ERROR`).
  - `%msg%n`: Log message followed by platform newline.
- **Lines 11–13 (`<root level="INFO">`)**: Sets the global minimum log threshold to `INFO` and attaches `MyconsoleAppender`.

### "Future-Me" Gotchas
- **Missing MDC Tokens in Log Pattern**: `UniqueIdFilter` populates `MDC.put("transactionId", ...)` and `MDC.put("correlationId", ...)`, yet `logback.xml` does **not** include `%X{transactionId}` or `%X{correlationId}` in `<pattern>`, so those correlation IDs are stored in the `apilogs` DB table but never appear in console log lines!
- **Indentation Whitespace in `<pattern>`**: Leading tabs/spaces on line 6 are printed literally before every timestamp in the console output.
- **`slf4j-simple` Conflict**: As noted in Chapter 1, `pom.xml` includes `slf4j-simple`, which can conflict with Logback on the classpath.
