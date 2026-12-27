import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type DiscoveryStory } from './story';

const REGISTRY = 'https://microservices.io/patterns/service-registry.html';

export const discovery: Lesson<DiscoveryStory> = {
  id: 'service-discovery',
  name: 'Service discovery',
  title: 'Service discovery animation',
  heading: 'Service discovery: find it when it moves',
  intro: 'To call a service, you need its address. But copies of a service start, stop and move all day. Service discovery helps a caller find one that works.',
  question: 'What happens?',
  choices: [
    { id: 'normal', label: 'Normal day' },
    { id: 'crash', label: 'A copy crashes' },
    { id: 'busy', label: 'Busy day' },
    { id: 'reg', label: 'Registry down' },
    { id: 'router', label: 'Router' },
  ],
  start: 'normal',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'Two callers looking for copies of the Payment service, one with a fixed address and one with a registry',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notes: [
    {
      title: 'Real systems are slower',
      html: 'With Eureka, a registry made by Netflix, copies check in <a href="https://www.baeldung.com/eureka-self-preservation-renewal">every 30 seconds and are removed after 90</a>. So a dead copy can stay on the list for a while, and callers must be ready to try another.',
    },
    {
      title: 'Running isn’t the same as healthy',
      html: `A copy can check in and still be broken. So some registries also <a href="${REGISTRY}">ask each copy if it’s OK</a>, with a health check.`,
    },
    {
      title: 'Someone else can check in for you',
      html: `Here each copy reports itself. In other systems, <a href="${REGISTRY}">a separate program</a> does it for them.`,
    },
    {
      title: 'You may already have it',
      html: 'Cloud load balancers and Kubernetes do this <a href="https://microservices.io/patterns/server-side-discovery.html">with a router</a>, so you often don’t need to build it yourself.',
    },
  ],
  small: 'All addresses and numbers are made up, and time slows down in places. Only the ratio is real: a copy is removed after three missed check-ins. On the timeline, an ochre call needed a second try. Order may only try again like this if a second try is safe, as on the <a href="#/idempotency">idempotency key page</a>.',
};
