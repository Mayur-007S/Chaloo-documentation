# Chapter 1: Environment, Tools & Maven Build System

Before any Java class compiles or a single HTTP endpoint serves traffic, **Chaloo** depends on a specific runtime environment, version-control hygiene rules, a self-bootstrapping Maven Wrapper, and a Maven Project Object Model (`pom.xml`) that coordinates Spring Boot `3.5.6`, Java `21`, MySQL `8+`, JWT cryptography, Lombok annotation processing, and Thymeleaf templating.

---

## 1.1 Runtime & System Requirements

Inferred directly from `pom.xml`, `application-prod.properties`, `application-dev.properties`, and `.mvn/wrapper/maven-wrapper.properties`:

| Requirement | Version / Value | Where Verified | Purpose |
| :--- | :--- | :--- | :--- |
| **Java Development Kit (JDK)** | **Java 21 (LTS)** | `pom.xml` line 30 (`<java.version>21</java.version>`) | Required for Java 21 features used in the codebase (`record` types, multi-line text blocks `"""..."""`, `List.getFirst()` in tests, `Map.of(...)`). |
| **Build Tool** | **Apache Maven 3.9.11** (via Wrapper 3.3.4) | `.mvn/wrapper/maven-wrapper.properties` | Compiles sources, runs Lombok annotation processor, runs Surefire tests, and packages an executable Spring Boot fat JAR. |
| **Relational Database** | **MySQL 8.x** | `pom.xml` (`mysql-connector-j`), `application-*.properties` (`MySQLDialect`, `DATE_ADD`, `chaloo_db`) | Stores `users`, `cars`, `trips`, `bookings`, `payments`, `reviews`, `password_reset_tokens`, and `apilogs`. |
| **SMTP Mail Relay** | **Gmail SMTP (`smtp.gmail.com:587`)** | `application-*.properties` lines 12–18 | Sends HTML transactional emails over STARTTLS using `EMAIL_USERNAME` and `EMAIL_PASSWORD` (Google App Password). |
| **OS & Line Endings** | Cross-platform (Linux/macOS/Windows) | `.gitattributes` | Enforces LF on `/mvnw` (POSIX shell) and CRLF on `*.cmd` (Windows batch). |
| **Optional / Disabled Broker** | Apache ActiveMQ Artemis (`localhost:63010`) | `pom.xml` lines 119–122 (commented out), `application-*.properties` | Prepared for async JMS email queueing (`email_queue`), currently disabled. |

---

## 1.2 `.gitignore`

### Why This Exists
Prevents build outputs (`target/`), IDE metadata (Eclipse/STS, IntelliJ IDEA, NetBeans, VS Code), Maven Wrapper binaries, and—most critically—the local `.env` secrets file from ever being committed to Git.

### Exact File Content
```gitignore
1: HELP.md
2: target/
3: .mvn/wrapper/maven-wrapper.jar
4: !**/src/main/**/target/
5: !**/src/test/**/target/
6: 
7: ### STS ###
8: .apt_generated
9: .classpath
10: .factorypath
11: .project
12: .settings
13: .springBeans
14: .sts4-cache
15: 
16: ### IntelliJ IDEA ###
17: .idea
18: *.iws
19: *.iml
20: *.ipr
21: 
22: ### NetBeans ###
23: /nbproject/private/
24: /nbbuild/
25: /dist/
26: /nbdist/
27: /.nb-gradle/
28: build/
29: !**/src/main/**/build/
30: !**/src/test/**/build/
31: 
32: ### VS Code ###
33: .vscode/
34: .env
```

### Line-by-Line Breakdown
- **Line 1 (`HELP.md`)**: Spring Initializr generates a `HELP.md` cheat sheet; ignoring it keeps the repo clean.
- **Line 2 (`target/`)**: Ignores Maven's compiled classes, fat JARs, and Surefire XML reports (`target/surefire-reports`).
- **Line 3 (`.mvn/wrapper/maven-wrapper.jar`)**: Keeps downloaded wrapper JARs out of Git (note: this repo uses `distributionType=only-script`, so no wrapper JAR is needed anyway).
- **Lines 4–5 (`!**/src/main/**/target/`, `!**/src/test/**/target/`)**: Negation patterns ensuring that if any Java package happens to be named `target`, its source files are not accidentally ignored.
- **Lines 7–33**: Standard IDE exclusions for Spring Tool Suite / Eclipse (`.classpath`, `.project`, `.settings`, `.apt_generated`), IntelliJ IDEA (`.idea`, `*.iml`), NetBeans/Gradle (`build/`), and VS Code (`.vscode/`).
- **Line 34 (`.env`)**: **Critical security rule.** `ChalooApplication.java` loads `.env` from `./` at startup (`Dotenv`). Ignoring `.env` prevents `DATABASE_URL`, `DB_PASSWORD`, `JWT_SECRET`, and `EMAIL_PASSWORD` from leaking into Git history.

### "Future-Me" Gotchas
- **Admin Dashboard vs `target/`**: `AdminController.emailTestDashboard()` reads XML files directly from `System.getProperty("user.dir") + "/target/surefire-reports"`. Because `target/` is gitignored, you **must** run `./mvnw test` on the host machine before hitting `/api/v1/admin/email-test-dashboard`, or the dashboard displays `"No test reports found in target/surefire-reports"`.

---

## 1.3 `.gitattributes`

### Why This Exists
If a Windows developer checks out the repository with `core.autocrlf=true`, Git would convert `/mvnw` to CRLF—which breaks `/bin/sh` execution on Linux/macOS with `\r: command not found`. Conversely, Windows `cmd.exe` expects CRLF in `.cmd` batch scripts.

### Exact File Content
```gitattributes
1: /mvnw text eol=lf
2: *.cmd text eol=crlf
```

### Line-by-Line Breakdown
- **Line 1 (`/mvnw text eol=lf`)**: Forces Unix LF line endings on the POSIX shell wrapper script at the repo root regardless of developer OS.
- **Line 2 (`*.cmd text eol=crlf`)**: Forces Windows CRLF line endings on `mvnw.cmd` and any other `.cmd` scripts.

---

## 1.4 `.mvn/wrapper/maven-wrapper.properties`

### Why This Exists
Guarantees every developer and CI runner builds **Chaloo** with the exact same Apache Maven version (`3.9.11`), without requiring Maven to be pre-installed globally.

### Exact File Content
```properties
1: wrapperVersion=3.3.4
2: distributionType=only-script
3: distributionUrl=https://repo.maven.apache.org/maven2/org/apache/maven/apache-maven/3.9.11/apache-maven-3.9.11-bin.zip
```

### Line-by-Line Breakdown
- **Line 1 (`wrapperVersion=3.3.4`)**: Version of Apache Maven Wrapper (`mvnw` / `mvnw.cmd`) that generated these scripts.
- **Line 2 (`distributionType=only-script`)**: Uses the pure-shell / PowerShell download mechanism so zero binary `.jar` files need to be committed inside `.mvn/wrapper/`.
- **Line 3 (`distributionUrl=...`)**: Exact download URL from Maven Central for Apache Maven `3.9.11`. On first run, `mvnw` caches this zip under `~/.m2/wrapper/dists/`.

---

## 1.5 `mvnw` & `mvnw.cmd` (Maven Wrapper Executables)

### Why This Exists
Provides zero-setup build portability across POSIX shells (`mvnw`, 295 lines) and Windows Command Prompt/PowerShell (`mvnw.cmd`, 189 lines).

### Architecture & Key Section Breakdown
Because `mvnw` (295 lines) and `mvnw.cmd` (189 lines) are standard Apache Maven Wrapper 3.3.4 generated scripts, here is how each section operates at runtime:

- **`mvnw` (POSIX `/bin/sh`, 295 lines)**:
  - **Lines 1–33**: Apache 2.0 license header, environment variable documentation (`JAVA_HOME`, `MVNW_REPOURL`, `MVNW_USERNAME`, `MVNW_PASSWORD`, `MVNW_VERBOSE`), and strict shell safety (`set -euf`, optional `set -x` when `MVNW_VERBOSE=debug`).
  - **Lines 35–42**: Cygwin/MinGW path translation (`cygpath`).
  - **Lines 44–80 (`set_java_home`)**: Locates `java` and `javac` either from `$JAVA_HOME/bin` (handling IBM AIX `$JAVA_HOME/jre/sh` edge case) or via `command -v`. Fails fast if no JDK is found.
  - **Lines 81–295**: Parses `distributionUrl` from `.mvn/wrapper/maven-wrapper.properties`, computes a deterministic hash path inside `~/.m2/wrapper/dists/`, downloads `apache-maven-3.9.11-bin.zip` using `curl`, `wget`, or a compiled inline Java HTTP helper (if neither `curl` nor `wget` exists), optionally verifies `distributionSha256Sum`, extracts the archive, and `exec`s `mvn` forwarding all CLI arguments (`"$@"`).

- **`mvnw.cmd` (Windows Batch + Embedded PowerShell polyglot, 189 lines)**:
  - **Lines 1–45**: Batch preamble that resets `PSModulePath`, invokes `powershell -noprofile` on itself (`%~f0`) to resolve `MVN_CMD`, and executes `"%__MVNW_CMD__%" %*`.
  - **Lines 46–189 (`: end batch / begin powershell #>`)**: PowerShell script that reads `.mvn/wrapper/maven-wrapper.properties`, enforces `[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::Tls12`, downloads the Maven 3.9.11 archive via `System.Net.WebClient` (supporting `MVNW_REPOURL` and `MVNW_USERNAME`/`MVNW_PASSWORD`), verifies SHA-256 if configured, expands the zip with `Expand-Archive`, and outputs `MVN_CMD=...` back to the batch caller.

### "Future-Me" Gotchas
- **Offline / Air-Gapped Environments**: First invocation of `./mvnw` requires HTTPS access to `repo.maven.apache.org` unless `~/.m2/wrapper/dists/` is already populated or `MVNW_REPOURL` points to an internal mirror (Nexus/Artifactory).
- **Executable Bit**: On Linux/macOS, if `chmod +x mvnw` was lost, run `chmod +x mvnw` or `sh mvnw spring-boot:run`.

---

## 1.6 `pom.xml` — Complete Line-by-Line Breakdown

### Why This Exists
`pom.xml` is the single source of truth for **Chaloo**'s coordinates, Spring Boot parent BOM (Bill of Materials), Java compiler version, runtime libraries, annotation processors, and fat-JAR packaging plugin.

### Exact File Content
```xml
  1: <?xml version="1.0" encoding="UTF-8"?>
  2: <project xmlns="http://maven.apache.org/POM/4.0.0" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  3: 	xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 https://maven.apache.org/xsd/maven-4.0.0.xsd">
  4: 	<modelVersion>4.0.0</modelVersion>
  5: 	<parent>
  6: 		<groupId>org.springframework.boot</groupId>
  7: 		<artifactId>spring-boot-starter-parent</artifactId>
  8: 		<version>3.5.6</version>
  9: 		<relativePath/> <!-- lookup parent from repository -->
 10: 	</parent>
 11: 	<groupId>com.api</groupId>
 12: 	<artifactId>Chaloo</artifactId>
 13: 	<version>0.0.1-SNAPSHOT</version>
 14: 	<name>Chaloo</name>
 15: 	<description>This is project is car journey booking system.</description>
 16: 	<url/>
 17: 	<licenses>
 18: 		<license/>
 19: 	</licenses>
 20: 	<developers>
 21: 		<developer/>
 22: 	</developers>
 23: 	<scm>
 24: 		<connection/>
 25: 		<developerConnection/>
 26: 		<tag/>
 27: 		<url/>
 28: 	</scm>
 29: 	<properties>
 30: 		<java.version>21</java.version>
 31: 	</properties>
 32: 	<dependencies>
 33: 		<dependency>
 34: 			<groupId>org.springframework.boot</groupId>
 35: 			<artifactId>spring-boot-starter-mail</artifactId>
 36: 		</dependency>
 37: 		<dependency>
 38: 			<groupId>org.springframework.boot</groupId>
 39: 			<artifactId>spring-boot-starter-actuator</artifactId>
 40: 		</dependency>
 41: 		<dependency>
 42: 			<groupId>org.springframework.boot</groupId>
 43: 			<artifactId>spring-boot-starter-cache</artifactId>
 44: 		</dependency>
 45: 		<dependency>
 46: 			<groupId>org.springframework.boot</groupId>
 47: 			<artifactId>spring-boot-starter-data-jpa</artifactId>
 48: 		</dependency>
 49: 		<dependency>
 50: 			<groupId>org.springframework.boot</groupId>
 51: 			<artifactId>spring-boot-starter-validation</artifactId>
 52: 		</dependency>
 53: 		<dependency>
 54: 			<groupId>org.springframework.boot</groupId>
 55: 			<artifactId>spring-boot-starter-web</artifactId>
 56: 		</dependency>
 57: 		<dependency>
 58: 		    <groupId>jakarta.validation</groupId>
 59: 		    <artifactId>jakarta.validation-api</artifactId>
 60: 		</dependency>
 61: 		<dependency>
 62: 		    <groupId>org.slf4j</groupId>
 63: 		    <artifactId>slf4j-simple</artifactId>
 64: 		</dependency>
 65: 		<dependency>
 66: 			<groupId>com.mysql</groupId>
 67: 			<artifactId>mysql-connector-j</artifactId>
 68: 			<scope>runtime</scope>
 69: 		</dependency>
 70: 		<dependency>
 71: 			<groupId>org.projectlombok</groupId>
 72: 			<artifactId>lombok</artifactId>
 73: 			<version>1.18.34</version> <!-- or latest -->
 74:     		<scope>provided</scope>
 75: 		</dependency>
 76: 		<dependency>
 77: 			<groupId>org.springframework.security</groupId>
 78: 			<artifactId>spring-security-test</artifactId>
 79: 			<scope>test</scope>
 80: 		</dependency>
 81: 		<dependency>
 82: 			<groupId>org.springframework.boot</groupId>
 83: 			<artifactId>spring-boot-starter-oauth2-client</artifactId>
 84: 		</dependency>
 85:     
 86: 				<dependency>
 87: 		    <groupId>io.jsonwebtoken</groupId>
 88: 		    <artifactId>jjwt-api</artifactId>
 89: 		    <version>0.12.5</version>
 90: 		</dependency>
 91: 		<!-- https://mvnrepository.com/artifact/io.jsonwebtoken/jjwt-impl -->
 92: 		<dependency>
 93: 		    <groupId>io.jsonwebtoken</groupId>
 94: 		    <artifactId>jjwt-impl</artifactId>
 95: 		    <version>0.12.5</version>
 96: 		    <scope>runtime</scope>
 97: 		</dependency>
 98: 		<!-- https://mvnrepository.com/artifact/io.jsonwebtoken/jjwt-jackson -->
 99: 		<dependency>
100: 		    <groupId>io.jsonwebtoken</groupId>
101: 		    <artifactId>jjwt-jackson</artifactId>
102: 		    <version>0.12.5</version>
103: 		    <scope>runtime</scope>
104: 		</dependency>
105: 		<dependency>
106: 			<groupId>org.springframework.boot</groupId>
107: 			<artifactId>spring-boot-starter-test</artifactId>
108: 			<scope>test</scope>
109: 		</dependency>
110: 		<dependency>
111: 			<groupId>org.springframework.boot</groupId>
112: 			<artifactId>spring-boot-starter-thymeleaf</artifactId>
113: 		</dependency>
114: 		<dependency>
115: 			<groupId>io.github.cdimascio</groupId>
116: 			<artifactId>dotenv-java</artifactId>
117: 			<version>3.0.0</version>
118: 		</dependency>
119: <!--		<dependency>
120: 			<groupId>org.springframework.boot</groupId>
121: 			<artifactId>spring-boot-starter-artemis</artifactId>
122: 		</dependency>-->
123: 		<!--<dependency>
124: 			<groupId>org.springframework.boot</groupId>
125: 			<artifactId>spring-boot-docker-compose</artifactId>
126: 			<scope>runtime</scope>
127: 			<optional>true</optional>
128: 		</dependency>-->
129: 	</dependencies>
130: 
131: 	<build>
132: 		<plugins>
133: 			<plugin>
134: 				<groupId>org.apache.maven.plugins</groupId>
135: 				<artifactId>maven-compiler-plugin</artifactId>
136: 				<configuration>
137: 					<annotationProcessorPaths>
138: 						<path>
139: 							<groupId>org.projectlombok</groupId>
140: 							<artifactId>lombok</artifactId>
141: 						</path>
142: 					</annotationProcessorPaths>
143: 				</configuration>
144: 			</plugin>
145: 			<plugin>
146: 				<groupId>org.springframework.boot</groupId>
147: 				<artifactId>spring-boot-maven-plugin</artifactId>
148: 				<configuration>
149: 					<excludes>
150: 						<exclude>
151: 							<groupId>org.projectlombok</groupId>
152: 							<artifactId>lombok</artifactId>
153: 						</exclude>
154: 					</excludes>
155: 				</configuration>
156: 			</plugin>
157: 		</plugins>
158: 	</build>
159: 
160: </project>
```

### Line-by-Line Breakdown
- **Lines 1–4**: Standard Maven 4.0.0 POM XML declaration and schema binding.
- **Lines 5–10 (`<parent>`)**: Inherits `spring-boot-starter-parent` **3.5.6**. This manages compatible versions for all `spring-boot-starter-*` artifacts, Hibernate, Jackson, Tomcat, Logback, JUnit 5, Mockito, and Maven plugins. `<relativePath/>` forces lookup from local `.m2` or Maven Central rather than a parent directory.
- **Lines 11–15**: Project Maven coordinates: `groupId = com.api`, `artifactId = Chaloo`, `version = 0.0.1-SNAPSHOT`, producing `target/Chaloo-0.0.1-SNAPSHOT.jar`.
- **Lines 16–28**: Empty Spring Initializr placeholder tags (`url`, `licenses`, `developers`, `scm`).
- **Lines 29–31 (`<java.version>21</java.version>`)**: Sets `maven.compiler.source` and `maven.compiler.target` to JDK 21 via the Spring Boot parent POM.
- **Lines 33–36 (`spring-boot-starter-mail`)**: Provides `JavaMailSender`, `MimeMessageHelper`, and Jakarta Mail (`jakarta.mail.*`) used by `MailServiceImpl`.
- **Lines 37–40 (`spring-boot-starter-actuator`)**: Exposes operational endpoints (`/actuator/health`, `/actuator/info`, etc.). Note: `SecurityConfig` does NOT whitelist `/actuator/**`, so actuator routes require JWT authentication by default!
- **Lines 41–44 (`spring-boot-starter-cache`)**: Provides Spring's `@EnableCaching`, `@Cacheable`, `@CachePut`, `@CacheEvict`, and `CacheManager` (defaulting to in-memory `ConcurrentMapCacheManager` since no Redis/Caffeine starter is present).
- **Lines 45–48 (`spring-boot-starter-data-jpa`)**: Pulls in Hibernate ORM, HikariCP connection pool, Jakarta Persistence (`jakarta.persistence.*`), and Spring Data `JpaRepository`.
- **Lines 49–52 (`spring-boot-starter-validation`)**: Pulls in Hibernate Validator + Jakarta Validation for `@NotNull`, `@NotBlank`, `@Email`, `@Size`, `@Positive` used in `ObjectValidator` and `PasswordResetController`.
- **Lines 53–56 (`spring-boot-starter-web`)**: Embedded Apache Tomcat, Spring MVC (`@RestController`, `OncePerRequestFilter`, `ModelAndView`), and Jackson JSON serialization.
- **Lines 57–60 (`jakarta.validation-api`)**: Explicitly declares Jakarta Validation API (redundant with `spring-boot-starter-validation`, managed by parent BOM).
- **Lines 61–64 (`slf4j-simple`)**: **Important Quirk!** Explicitly pulls in `org.slf4j:slf4j-simple` alongside `spring-boot-starter-web`'s transitive `logback-classic`. See "Future-Me Gotchas" below.
- **Lines 65–69 (`mysql-connector-j`)**: MySQL JDBC Type-4 driver (`com.mysql.cj.jdbc.Driver`). `<scope>runtime</scope>` means source code compiles against `java.sql.*`/JPA without importing MySQL classes directly.
- **Lines 70–75 (`lombok` `1.18.34`, `provided`)**: Declared for compile-time boilerplate elimination (`@RequiredArgsConstructor`, `@Getter`, etc.), though most entities/services in this codebase still contain explicit getters/setters/constructors.
- **Lines 76–80 (`spring-security-test`, `test`)**: Test utilities for mocking Spring Security contexts (`SecurityMockMvcRequestPostProcessors`, etc.).
- **Lines 81–84 (`spring-boot-starter-oauth2-client`)**: Included in the POM to pull in Spring Security 6 (`spring-boot-starter-security` transitively) plus OAuth2 client support (which is commented out in `application-*.properties` and not active in `SecurityConfig`).
- **Lines 86–104 (`io.jsonwebtoken:jjwt-api`, `jjwt-impl`, `jjwt-jackson` `0.12.5`)**: The modern JJWT 0.12.x split-artifact layout:
  - `jjwt-api` (compile scope): Public builder/parser interfaces (`Jwts`, `Claims`, `Keys`).
  - `jjwt-impl` (runtime scope): Cryptographic HMAC-SHA256 signing & parsing engine.
  - `jjwt-jackson` (runtime scope): JSON claim serialization/deserialization via Jackson.
- **Lines 105–109 (`spring-boot-starter-test`, `test`)**: JUnit 5 (Jupiter), Mockito, AssertJ, Hamcrest, and `@SpringBootTest`.
- **Lines 110–113 (`spring-boot-starter-thymeleaf`)**: Server-side HTML template engine (`SpringTemplateEngine`) used both for rich HTML emails (`MailServiceImpl`) and the Admin dashboard (`email-test-dashboard.html`).
- **Lines 114–118 (`io.github.cdimascio:dotenv-java` `3.0.0`)**: Reads `.env` at JVM startup in `ChalooApplication.main()` and copies variables into `System` properties so `${DATABASE_URL}` etc. resolve without OS-level `export`.
- **Lines 119–128 (Commented Out)**:
  - `spring-boot-starter-artemis`: Commented out alongside `EmailMessageProducer` and `EmailMessageConsumer`.
  - `spring-boot-docker-compose`: Commented out; would auto-manage Docker Compose services in dev.
- **Lines 131–158 (`<build><plugins>`)**:
  - `maven-compiler-plugin` (lines 133–144): Registers Lombok in `<annotationProcessorPaths>`—mandatory in Java 21 / Maven Compiler Plugin 3.13+ so annotation processors run cleanly.
  - `spring-boot-maven-plugin` (lines 145–156): Repackages `target/Chaloo-0.0.1-SNAPSHOT.jar` into an executable fat JAR while excluding `lombok` from `BOOT-INF/lib`.

### "Future-Me" Gotchas
1. **Dual SLF4J Providers (`slf4j-simple` vs `logback-classic`)**: `pom.xml` declares `org.slf4j:slf4j-simple` while `spring-boot-starter-web` transitively brings in `ch.qos.logback:logback-classic` (which `src/main/resources/logback.xml` configures). At runtime, SLF4J 2.x prints `"SLF4J(W): Class path contains multiple SLF4J providers"` and picks whichever provider appears first on the classpath—if `slf4j-simple` wins, Spring Boot can fail startup or ignore `logback.xml`! Remove `slf4j-simple` if `logback.xml` is intended to be authoritative.
2. **Spring Security via OAuth2 Starter**: Because `spring-boot-starter-security` is not explicitly declared, removing `spring-boot-starter-oauth2-client` would break compilation of `SecurityConfig`, `JwtFilter`, and `UserPrinciple` unless `spring-boot-starter-security` is added explicitly.
3. **Lombok Version Override**: `pom.xml` pins Lombok `1.18.34` inside `<dependencies>`, while `<annotationProcessorPaths>` omits `<version>` (inheriting Spring Boot parent's managed Lombok version). Keeping both aligned avoids subtle IDE/Maven mismatches.
