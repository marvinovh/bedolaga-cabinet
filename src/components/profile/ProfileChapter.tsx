import { motion } from 'framer-motion';
import type { ReactNode } from 'react';
import { staggerItem } from '../motion/transitions';
export function ProfileChapter({
  number,
  title,
  children,
}: {
  number: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <motion.section variants={staggerItem} className="rv-profile-chapter">
      <span className="rv-d rv-profile-number" aria-hidden="true">
        {number}
      </span>
      <div className="rv-profile-chapter-body">
        <h2 className="rv-d rv-profile-chapter-title">{title}</h2>
        {children}
      </div>
    </motion.section>
  );
}

