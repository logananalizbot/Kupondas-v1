import type {ReactNode} from 'react';

const SAFE_COLOR_RE = /^(#[0-9a-fA-F]{3,8}|[a-zA-Z]{3,20})$/;

function sanitizeColor(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const cleaned = raw.trim().replace(/^['"]|['"]$/g, '');
  return SAFE_COLOR_RE.test(cleaned) ? cleaned : undefined;
}

/**
 * Safely parses a limited subset of inline formatting tags (<font color="..."> and <b>)
 * into pure React elements without using dangerouslySetInnerHTML.
 */
export function parseRichTextNodes(input: string, keyPrefix = 'rt'): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRegex = /(<font\s+color\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))\s*>|<\/font>|<b>|<\/b>|<strong>|<\/strong>)/gi;

  interface StackFrame {
    tag: 'font' | 'b';
    color?: string;
    children: ReactNode[];
  }

  const root: ReactNode[] = [];
  const stack: StackFrame[] = [];
  let lastIndex = 0;
  let seq = 0;

  const pushNode = (node: ReactNode) => {
    if (stack.length > 0) {
      stack[stack.length - 1].children.push(node);
    } else {
      root.push(node);
    }
  };

  let match: RegExpExecArray | null;
  while ((match = tokenRegex.exec(input)) !== null) {
    if (match.index > lastIndex) {
      pushNode(input.slice(lastIndex, match.index));
    }
    const token = match[0].toLowerCase();
    if (token.startsWith('<font')) {
      const color = sanitizeColor(match[2] ?? match[3] ?? match[4]);
      stack.push({tag: 'font', color, children: []});
    } else if (token === '<b>' || token === '<strong>') {
      stack.push({tag: 'b', children: []});
    } else if (token === '</font>' || token === '</b>' || token === '</strong>') {
      const targetTag = token === '</font>' ? 'font' : 'b';
      // Pop matching frame if present
      let foundIdx = -1;
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag === targetTag) {
          foundIdx = i;
          break;
        }
      }
      if (foundIdx !== -1) {
        while (stack.length > foundIdx) {
          const frame = stack.pop()!;
          const key = `${keyPrefix}-${seq++}`;
          const el =
            frame.tag === 'font' ? (
              <span key={key} style={frame.color ? {color: frame.color} : undefined}>
                {frame.children}
              </span>
            ) : (
              <strong key={key} className="font-bold">
                {frame.children}
              </strong>
            );
          pushNode(el);
        }
      }
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < input.length) {
    pushNode(input.slice(lastIndex));
  }

  // Close any unclosed tags safely
  while (stack.length > 0) {
    const frame = stack.pop()!;
    const key = `${keyPrefix}-${seq++}`;
    const el =
      frame.tag === 'font' ? (
        <span key={key} style={frame.color ? {color: frame.color} : undefined}>
          {frame.children}
        </span>
      ) : (
        <strong key={key} className="font-bold">
          {frame.children}
        </strong>
      );
    pushNode(el);
  }

  nodes.push(...root);
  return nodes;
}

export function RichText({text, className}: {text: string; className?: string}) {
  return <span className={className}>{parseRichTextNodes(text)}</span>;
}
