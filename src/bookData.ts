import readmeRaw from '../README.md?raw';
import ch01Raw from '../docs/01-environment-and-build-system.md?raw';
import ch02Raw from '../docs/02-configuration-and-logging.md?raw';
import ch03Raw from '../docs/03-architecture-and-infrastructure.md?raw';
import ch04Raw from '../docs/04-domain-models-and-entities.md?raw';
import ch05Raw from '../docs/05-dtos-and-mappers.md?raw';
import ch06Raw from '../docs/06-repositories-and-data-access.md?raw';
import ch07Raw from '../docs/07-exceptions-and-error-handling.md?raw';
import ch08Raw from '../docs/08-authentication-and-business-services.md?raw';
import ch09Raw from '../docs/09-controllers-and-api-contracts.md?raw';
import ch10Raw from '../docs/10-email-scheduling-messaging-and-templates.md?raw';
import ch11Raw from '../docs/11-testing-strategy-and-test-suites.md?raw';
import ch12Raw from '../docs/12-build-deployment-and-existing-docs-audit.md?raw';

export interface BookChapter {
  id: string;
  number: string;
  title: string;
  subtitle: string;
  filePath: string;
  content: string;
  part: string;
}

export const BOOK_CHAPTERS: BookChapter[] = [
  {
    id: 'preface',
    number: '00',
    title: 'Cover, Preface & Table of Contents',
    subtitle: 'System architecture, stack overview & reading index',
    filePath: 'README.md',
    content: readmeRaw,
    part: 'Front Matter',
  },
  {
    id: 'ch-01',
    number: '01',
    title: 'Environment, Tools & Maven Build',
    subtitle: 'JDK 21, MySQL, wrapper scripts & pom.xml',
    filePath: 'docs/01-environment-and-build-system.md',
    content: ch01Raw,
    part: 'Part I · Foundations',
  },
  {
    id: 'ch-02',
    number: '02',
    title: 'Bootstrapping, Profiles & Logging',
    subtitle: 'ChalooApplication, properties & logback.xml',
    filePath: 'docs/02-configuration-and-logging.md',
    content: ch02Raw,
    part: 'Part I · Foundations',
  },
  {
    id: 'ch-03',
    number: '03',
    title: 'Cross-Cutting Infrastructure',
    subtitle: 'Security, JWT & audit filters, async pool & cache',
    filePath: 'docs/03-architecture-and-infrastructure.md',
    content: ch03Raw,
    part: 'Part I · Foundations',
  },
  {
    id: 'ch-04',
    number: '04',
    title: 'JPA Domain Models & Entities',
    subtitle: '10 entity & security principal classes',
    filePath: 'docs/04-domain-models-and-entities.md',
    content: ch04Raw,
    part: 'Part II · Data & Contracts',
  },
  {
    id: 'ch-05',
    number: '05',
    title: 'DTO Records & Mapping Layer',
    subtitle: '9 DTOs and 5 entity/DTO mappers',
    filePath: 'docs/05-dtos-and-mappers.md',
    content: ch05Raw,
    part: 'Part II · Data & Contracts',
  },
  {
    id: 'ch-06',
    number: '06',
    title: 'Repositories & SQL Queries',
    subtitle: '8 Spring Data JPA repositories & native queries',
    filePath: 'docs/06-repositories-and-data-access.md',
    content: ch06Raw,
    part: 'Part II · Data & Contracts',
  },
  {
    id: 'ch-07',
    number: '07',
    title: 'Exceptions & Error Handling',
    subtitle: 'ErrorResponse, 5 custom exceptions & advice',
    filePath: 'docs/07-exceptions-and-error-handling.md',
    content: ch07Raw,
    part: 'Part III · Services & APIs',
  },
  {
    id: 'ch-08',
    number: '08',
    title: 'Auth & Business Service Layer',
    subtitle: 'JwtService, UserDetailsService & 8 service modules',
    filePath: 'docs/08-authentication-and-business-services.md',
    content: ch08Raw,
    part: 'Part III · Services & APIs',
  },
  {
    id: 'ch-09',
    number: '09',
    title: 'Controllers & OpenAPI Specs',
    subtitle: '9 REST/MVC controllers & chalooAPIs drift audit',
    filePath: 'docs/09-controllers-and-api-contracts.md',
    content: ch09Raw,
    part: 'Part III · Services & APIs',
  },
  {
    id: 'ch-10',
    number: '10',
    title: 'Async Email, Cron & Templates',
    subtitle: 'MailServiceImpl, scheduling, JMS stubs & 10 HTML views',
    filePath: 'docs/10-email-scheduling-messaging-and-templates.md',
    content: ch10Raw,
    part: 'Part IV · Operations & Quality',
  },
  {
    id: 'ch-11',
    number: '11',
    title: 'Testing Strategy & Test Suites',
    subtitle: 'Mockito unit tests, E2E & SMTP integration suites',
    filePath: 'docs/11-testing-strategy-and-test-suites.md',
    content: ch11Raw,
    part: 'Part IV · Operations & Quality',
  },
  {
    id: 'ch-12',
    number: '12',
    title: 'Deployment, Docs Audit & Gotchas',
    subtitle: 'Packaging, pre-existing docs audit & bug registry',
    filePath: 'docs/12-build-deployment-and-existing-docs-audit.md',
    content: ch12Raw,
    part: 'Part IV · Operations & Quality',
  },
];
