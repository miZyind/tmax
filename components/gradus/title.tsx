import { GRADUS_TITLE } from '@/lib/constant';
import { cn } from '@/lib/utils';

const DELAYS = [
  '[animation-delay:0s]',
  '[animation-delay:0.22s]',
  '[animation-delay:0.44s]',
  '[animation-delay:0.66s]',
  '[animation-delay:0.88s]',
  '[animation-delay:1.1s]',
];
const LETTERS = Array.from(GRADUS_TITLE, (letter, index) => ({
  letter,
  key: `${index}${letter}`,
  delay: DELAYS[index % DELAYS.length],
}));

export function Title() {
  return (
    <h1
      aria-label={GRADUS_TITLE}
      className='font-display text-6xl font-bold tablet:text-5xl'
    >
      {LETTERS.map(({ letter, key, delay }) => (
        <span
          key={key}
          aria-hidden
          className={cn(
            'animate-gradus-breath motion-reduce:animate-none',
            delay,
          )}
        >
          {letter}
        </span>
      ))}
    </h1>
  );
}
