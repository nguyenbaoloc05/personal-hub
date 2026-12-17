import * as React from 'react'
import { Check, Copy, ExternalLink } from 'lucide-react'
import { parseMarkdownBlocks } from './markdownParser'
import { tokenizeMentions, type AgentDomain } from './agentUtils'
import { cn } from '@/lib/utils'

const DOMAIN_TAG_COLORS: Record<AgentDomain, string> = {
  calendar: 'bg-sky-500/15 text-sky-600 dark:text-sky-300 border-sky-500/30',
  todo: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300 border-emerald-500/30',
  pomodoro: 'bg-rose-500/15 text-rose-600 dark:text-rose-300 border-rose-500/30',
  study: 'bg-violet-500/15 text-violet-600 dark:text-violet-300 border-violet-500/30',
  scratchpad: 'bg-amber-500/15 text-amber-600 dark:text-amber-300 border-amber-500/30',
  web: 'bg-cyan-500/15 text-cyan-600 dark:text-cyan-300 border-cyan-500/30',
}

function CodeBlock({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = React.useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // Fallback for restricted clipboard environments
      const area = document.createElement('textarea')
      area.value = code
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      document.execCommand('copy')
      document.body.removeChild(area)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    }
  }

  return (
    <div
      data-testid="agent-code-block"
      className="my-2 overflow-hidden rounded-lg border border-border/80 bg-background/90"
    >
      <div className="flex items-center justify-between gap-2 border-b border-border/70 bg-muted/60 px-2.5 py-1">
        <span className="font-mono text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          data-testid="agent-code-copy-btn"
          className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="size-3 text-emerald-500" />
              <span className="text-emerald-600 dark:text-emerald-400">Đã copy</span>
            </>
          ) : (
            <>
              <Copy className="size-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-2.5 font-mono text-[11px] leading-relaxed text-foreground">
        <code>{code}</code>
      </pre>
    </div>
  )
}

const INLINE_PATTERN =
  /(\[[^\]]+\]\(https?:\/\/[^\s)]+\)|`[^`]+`|\*\*[^*]+\*\*|\*[^*\n]+\*|https?:\/\/[^\s<>()]+[^\s<>().,;:!?])/g

function renderInlineMarkdown(text: string): React.ReactNode {
  const mentionTokens = tokenizeMentions(text)
  return mentionTokens.map((mt, mIdx) => {
    if (mt.type === 'mention' && mt.domain) {
      return (
        <span
          key={`m-${mIdx}`}
          className={cn(
            'mx-0.5 inline-flex items-center rounded border px-1.5 py-0 font-mono text-[11px] font-semibold',
            DOMAIN_TAG_COLORS[mt.domain],
          )}
        >
          {mt.value}
        </span>
      )
    }

    const parts = mt.value.split(INLINE_PATTERN)
    return (
      <React.Fragment key={`t-${mIdx}`}>
        {parts.map((seg, sIdx) => {
          if (!seg) return null

          // Markdown link: [label](https://...)
          const linkMatch = seg.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/)
          if (linkMatch) {
            return (
              <a
                key={sIdx}
                href={linkMatch[2]}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-0.5 font-medium text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
              >
                <span>{linkMatch[1]}</span>
                <ExternalLink className="size-2.5 shrink-0" />
              </a>
            )
          }

          // Bare URL
          if (/^https?:\/\//i.test(seg)) {
            return (
              <a
                key={sIdx}
                href={seg}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all text-primary underline decoration-primary/40 underline-offset-2 hover:decoration-primary"
              >
                {seg}
              </a>
            )
          }

          // Inline code
          if (seg.startsWith('`') && seg.endsWith('`') && seg.length > 2) {
            return (
              <code
                key={sIdx}
                className="rounded border border-border/60 bg-background/80 px-1 py-0.5 font-mono text-[11px] text-foreground"
              >
                {seg.slice(1, -1)}
              </code>
            )
          }

          // Bold
          if (seg.startsWith('**') && seg.endsWith('**') && seg.length > 4) {
            return (
              <strong key={sIdx} className="font-semibold text-foreground">
                {seg.slice(2, -2)}
              </strong>
            )
          }

          // Italic
          if (seg.startsWith('*') && seg.endsWith('*') && seg.length > 2) {
            return (
              <em key={sIdx} className="italic">
                {seg.slice(1, -1)}
              </em>
            )
          }

          return <React.Fragment key={sIdx}>{seg}</React.Fragment>
        })}
      </React.Fragment>
    )
  })
}

export function AgentMarkdown({
  content,
  className,
}: {
  content: string
  className?: string
}) {
  const blocks = React.useMemo(() => parseMarkdownBlocks(content), [content])

  return (
    <div className={cn('space-y-2 text-xs leading-relaxed break-words', className)}>
      {blocks.map((block, idx) => {
        switch (block.type) {
          case 'heading': {
            const cls =
              block.level === 1
                ? 'text-sm font-bold text-foreground pt-1'
                : block.level === 2
                  ? 'text-[13px] font-semibold text-foreground pt-1'
                  : 'text-xs font-semibold text-foreground pt-0.5'
            return (
              <div key={idx} className={cls}>
                {renderInlineMarkdown(block.text)}
              </div>
            )
          }

          case 'code':
            return <CodeBlock key={idx} language={block.language} code={block.code} />

          case 'table':
            return (
              <div
                key={idx}
                data-testid="agent-markdown-table"
                className="my-2 overflow-x-auto rounded-lg border border-border/80 bg-background/70"
              >
                <table className="w-full border-collapse text-left text-[11px]">
                  <thead>
                    <tr className="border-b border-border/80 bg-muted/60">
                      {block.headers.map((header, hIdx) => (
                        <th key={hIdx} className="px-2.5 py-1.5 font-semibold text-foreground">
                          {renderInlineMarkdown(header)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/50">
                    {block.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-muted/25">
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-2.5 py-1.5 text-foreground/90 align-top">
                            {renderInlineMarkdown(cell)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )

          case 'ul':
            return (
              <ul key={idx} className="list-disc space-y-1 pl-4 text-foreground/95">
                {block.items.map((item, iIdx) => (
                  <li key={iIdx} className="leading-relaxed">
                    {renderInlineMarkdown(item)}
                  </li>
                ))}
              </ul>
            )

          case 'ol':
            return (
              <ol key={idx} className="list-decimal space-y-1 pl-4 text-foreground/95">
                {block.items.map((item, iIdx) => (
                  <li key={iIdx} className="leading-relaxed">
                    {renderInlineMarkdown(item)}
                  </li>
                ))}
              </ol>
            )

          case 'blockquote':
            return (
              <blockquote
                key={idx}
                className="border-l-2 border-primary/50 bg-primary/[0.04] pl-2.5 py-1 text-muted-foreground italic rounded-r"
              >
                {block.lines.map((line, lIdx) => (
                  <React.Fragment key={lIdx}>
                    {renderInlineMarkdown(line)}
                    {lIdx < block.lines.length - 1 && <br />}
                  </React.Fragment>
                ))}
              </blockquote>
            )

          case 'hr':
            return <hr key={idx} className="my-2 border-border/70" />

          case 'paragraph': {
            const lines = block.text.split('\n')
            return (
              <p key={idx} className="leading-relaxed">
                {lines.map((line, lIdx) => (
                  <React.Fragment key={lIdx}>
                    {renderInlineMarkdown(line)}
                    {lIdx < lines.length - 1 && <br />}
                  </React.Fragment>
                ))}
              </p>
            )
          }
        }
      })}
    </div>
  )
}
