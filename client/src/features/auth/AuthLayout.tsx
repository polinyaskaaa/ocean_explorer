import type { FormEvent, ReactNode } from 'react';
import LogbookShowcase from './LogbookShowcase';

interface Props {
  eyebrow: string;
  title: string;
  lead: string;
  onSubmit(event: FormEvent): void;
  children: ReactNode;
  footer: ReactNode;
}

/**
 * Спільний макет входу й реєстрації: ліворуч — запис із журналу занурень,
 * праворуч — форма в рамці приладу.
 */
export default function AuthLayout({ eyebrow, title, lead, onSubmit, children, footer }: Props) {
  return (
    <div className="auth">
      <LogbookShowcase />

      <form className="auth__form frame" onSubmit={onSubmit}>
        <p className="eyebrow">{eyebrow}</p>
        <h1>{title}</h1>
        <p className="muted auth__lead">{lead}</p>
        {children}
        <div className="auth__footer">{footer}</div>
      </form>
    </div>
  );
}
