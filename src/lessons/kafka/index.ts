import type { Lesson } from '../lesson';
import { axis, drawStage, drawTrace } from './drawing';
import { plan, type KafkaStory } from './story';

export const kafka: Lesson<KafkaStory> = {
  id: 'kafka-partitions',
  name: 'Kafka partitions',
  title: 'Kafka partitions animation',
  heading: 'Kafka partitions: share out one log',
  intro: 'A log is a list of messages that only grows at the end. If one worker reads it all, it can get too slow. So Kafka splits the log into smaller ones, called partitions, and a team shares the reading.',
  question: 'What happens?',
  choices: [
    { id: 'split', label: 'The basics' },
    { id: 'more', label: 'More workers' },
    { id: 'die', label: 'Worker dies' },
    { id: 'hot', label: 'Busy customer' },
    { id: 'groups', label: 'Two teams' },
  ],
  start: 'split',
  captionHeight: { wide: '3.9em', phone: '6.7em' },
  stageLabel: 'The Order service, four partitions of a topic, and the workers that read them',
  traceLabel: 'Timeline of both versions. Drag to move through it',
  plan,
  drawStage,
  drawTrace,
  axis,
  notes: [
    {
      title: 'Real timeouts are longer',
      html: 'By default, Kafka waits <a href="https://docs.confluent.io/platform/current/clients/consumer.html">45 seconds</a> without a sign of life before it gives a worker’s partitions to someone else.',
    },
    {
      title: 'Don’t add too many workers',
      html: 'Workers beyond the number of partitions <a href="https://docs.confluent.io/cloud/current/client-apps/consumer.html">sit idle</a>, and they make sharing out the work slower.',
    },
    {
      title: 'The key decides everything',
      html: 'Kafka keeps the order only <a href="https://kafka.apache.org/intro">inside one partition</a>. So pick a key that keeps together what must stay in order, like all events of one order.',
    },
    {
      title: 'Copies keep it safe',
      html: 'Real Kafka also keeps copies of every partition on several computers, so one can fail. That isn’t shown here.',
    },
  ],
  small: 'The shop and all numbers are made up, and time slows down in places. In Kafka’s own words, a worker is a “consumer”, a team is a “consumer group”, and a flag is a “committed offset”. Real Kafka turns the key into a number to pick the partition. Here A and E always go to partition 0, B and F to 1, and so on.',
};
