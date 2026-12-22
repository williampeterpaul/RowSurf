import { FunctionComponent } from 'react';
import { Typography, type TypographyProps } from '@mantine/core';
import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

const components: Components = {
  a: ({ node: _, ...props }) => (
    <a {...props} target='_blank' rel='noopener noreferrer' />
  )
};

const Markdown: FunctionComponent<TypographyProps & { children: string }> = ({
  children,
  ...props
}) => (
  <Typography {...props} className='markdown'>
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
      {children}
    </ReactMarkdown>
  </Typography>
);

export default Markdown;
