import React from 'react';
import clsx from 'clsx';
import {useCodeBlockContext} from '@docusaurus/theme-common/internal';
import type {Props} from '@theme/CodeBlock/Layout';
import Container from '@theme/CodeBlock/Container';
import Content from '@theme/CodeBlock/Content';
import Buttons from '@theme/CodeBlock/Buttons';
import Title from '@theme/CodeBlock/Title';

const labels: Record<string, string> = {
  bash: 'Bash', sh: 'Shell', shell: 'Shell', powershell: 'PowerShell',
  js: 'JavaScript', javascript: 'JavaScript', ts: 'TypeScript',
  cpp: 'C++', csharp: 'C#', python: 'Python', java: 'Java',
  plain: 'Text', text: 'Text', plaintext: 'Text', undefined: 'Text',
};

// Keep Prism, native copying, wrapping, titles and highlighted line numbers.
// Put the controls in their own row so they never cover a long command.
export default function CodeBlockLayout({className}: Props): React.JSX.Element {
  const {metadata} = useCodeBlockContext();
  const language = metadata.language || 'text';
  return (
    <Container as="div" className={clsx('kb-code', className, metadata.className)}>
      <div className="kb-code-bar">
        {metadata.title
          ? <Title>{metadata.title}</Title>
          : <span translate="no">{labels[language] ?? language.toUpperCase()}</span>}
        <Buttons className="kb-code-actions" />
      </div>
      <Content />
    </Container>
  );
}
