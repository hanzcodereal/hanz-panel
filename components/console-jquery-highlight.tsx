'use client';

import React, { useLayoutEffect, useRef } from 'react';
import $ from 'jquery';
import { tokenizeConsoleLine } from '@/lib/console-highlight';

const LOCAL_LINK_PATTERN =
  /(?:https?:\/\/)?(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\]):(\d{2,5})(\/[^\s"'<>)\]]*)?/gi;

interface TextPart {
  text: string;
  port?: number;
  path?: string;
}

function splitLocalLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let last = 0;
  for (const match of text.matchAll(LOCAL_LINK_PATTERN)) {
    const port = Number(match[1]);
    const index = match.index ?? 0;
    if (!Number.isInteger(port) || port < 80 || port > 65535) continue;
    if (index > last) parts.push({ text: text.slice(last, index) });
    parts.push({ text: match[0], port, path: match[2] || '/' });
    last = index + match[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts.length > 0 ? parts : [{ text }];
}

interface JqueryHighlightedTextProps {
  text: string;
  defaultClass?: string;
  emptyFallback?: string;
}

export default function JqueryHighlightedText({
  text,
  defaultClass = '',
  emptyFallback = '\u00A0',
}: JqueryHighlightedTextProps) {
  const containerRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const $container = $(el);
    $container.empty();

    if (!text) {
      $container.append($('<span>').text(emptyFallback));
      return;
    }

    const tokens = tokenizeConsoleLine(text, defaultClass);
    if (tokens.length === 0) {
      $container.append($('<span>').text(emptyFallback));
      return;
    }

    const nodes: HTMLElement[] = [];
    for (const tok of tokens) {
      for (const part of splitLocalLinks(tok.text)) {
        const $span = $('<span>').text(part.text);
        if (tok.className) {
          $span.addClass(tok.className);
        }
        if (tok.style) {
          $span.css(tok.style as Record<string, string | number>);
        }
        if (part.port !== undefined) {
          $span
            .addClass('underline decoration-dotted underline-offset-2 cursor-pointer hover:text-sky-300')
            .attr('data-localhost-port', String(part.port))
            .attr('data-localhost-path', part.path || '/')
            .attr('title', 'Klik untuk membuka localhost ini');
        }
        const domNode = $span.get(0);
        if (domNode) {
          nodes.push(domNode);
        }
      }
    }

    $container.append(nodes);
  }, [text, defaultClass, emptyFallback]);

  return <span ref={containerRef} data-jquery-highlight="true" />;
}
