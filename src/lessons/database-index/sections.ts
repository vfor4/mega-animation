import type { Extra } from '../lesson';
import { bookHtml, connectBook } from './book';
import { connectGrow, growHtml } from './grow';
import './sections.css';

/** A tree to grow yourself, and the phone book. */
export const sections: Extra = {
  html: growHtml + bookHtml,
  connect() {
    const ends = [connectGrow(), connectBook()];
    return () => ends.forEach((end) => end());
  },
};
