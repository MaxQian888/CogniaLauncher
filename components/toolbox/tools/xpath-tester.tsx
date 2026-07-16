'use client';

import { useCallback, useMemo, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  ToolSection,
  ToolTextArea,
  ToolValidationMessage,
} from '@/components/toolbox/tool-layout';
import { useLocale } from '@/components/providers/locale-provider';
import { useToolIO } from '@/hooks/toolbox/use-tool-io';
import { TOOLBOX_LIMITS } from '@/lib/constants/toolbox-limits';
import type { ToolComponentProps } from '@/types/toolbox';

/* -------------------------------------------------------------------------- */
/*  Helpers                                                                    */
/* -------------------------------------------------------------------------- */

/** XPathResult.ORDERED_NODE_SNAPSHOT_TYPE — referenced numerically so the tool
 *  does not depend on the `XPathResult` global being defined at module scope. */
const ORDERED_NODE_SNAPSHOT_TYPE = 7;

function hasParserError(doc: Document): boolean {
  return (
    !doc.documentElement ||
    doc.documentElement.nodeName === 'parsererror' ||
    doc.getElementsByTagName('parsererror').length > 0
  );
}

function evaluateXPath(doc: Document, expression: string): Node[] {
  const evaluate =
    typeof doc.evaluate === 'function'
      ? doc.evaluate.bind(doc)
      : typeof document !== 'undefined' && typeof document.evaluate === 'function'
        ? document.evaluate.bind(document)
        : null;
  if (!evaluate) {
    throw new Error('XPath evaluation is not supported in this runtime');
  }

  const snapshot = evaluate(expression, doc, null, ORDERED_NODE_SNAPSHOT_TYPE, null);
  const nodes: Node[] = [];
  for (let i = 0; i < snapshot.snapshotLength; i += 1) {
    const node = snapshot.snapshotItem(i);
    if (node) nodes.push(node);
  }
  return nodes;
}

function serializeNode(node: Node): string {
  if (node.nodeType === Node.ELEMENT_NODE) {
    try {
      return new XMLSerializer().serializeToString(node);
    } catch {
      return node.textContent ?? '';
    }
  }
  if (node.nodeType === Node.ATTRIBUTE_NODE) {
    const attr = node as Attr;
    return `${attr.name}="${attr.value}"`;
  }
  return node.nodeValue ?? node.textContent ?? '';
}

/* -------------------------------------------------------------------------- */
/*  Component                                                                  */
/* -------------------------------------------------------------------------- */

export default function XpathTester({ className }: ToolComponentProps) {
  const { t } = useLocale();
  const [expression, setExpression] = useState('');
  const [documentText, setDocumentText] = useState('');

  const { text, count, error, hasResult } = useMemo(() => {
    const expr = expression.trim();
    if (!expr || !documentText.trim()) {
      return { text: '', count: 0, error: null as string | null, hasResult: false };
    }

    if (documentText.length > TOOLBOX_LIMITS.converterChars) {
      return {
        text: '',
        count: 0,
        error: t('toolbox.tools.shared.inputTooLarge', {
          limit: TOOLBOX_LIMITS.converterChars.toLocaleString(),
        }),
        hasResult: false,
      };
    }

    let doc: Document;
    try {
      doc = new DOMParser().parseFromString(documentText, 'text/xml');
    } catch {
      return { text: '', count: 0, error: t('toolbox.tools.xpathTester.invalidXml'), hasResult: false };
    }
    if (hasParserError(doc)) {
      return { text: '', count: 0, error: t('toolbox.tools.xpathTester.invalidXml'), hasResult: false };
    }

    try {
      const nodes = evaluateXPath(doc, expr);
      return {
        text: nodes.map(serializeNode).join('\n'),
        count: nodes.length,
        error: null,
        hasResult: true,
      };
    } catch {
      return {
        text: '',
        count: 0,
        error: t('toolbox.tools.xpathTester.invalidExpression'),
        hasResult: false,
      };
    }
  }, [expression, documentText, t]);

  const getOutput = useCallback(() => text, [text]);
  useToolIO({ onInject: setDocumentText, getOutput });

  return (
    <div className={className}>
      <div className="space-y-4">
        <ToolSection title={t('toolbox.tools.xpathTester.expression')}>
          <div className="space-y-2">
            <Label htmlFor="xpath-expression" className="text-sm font-medium">
              {t('toolbox.tools.xpathTester.expression')}
            </Label>
            <Input
              id="xpath-expression"
              value={expression}
              onChange={(event) => setExpression(event.target.value)}
              placeholder={t('toolbox.tools.xpathTester.expressionPlaceholder')}
              className="font-mono text-sm"
            />
          </div>
        </ToolSection>

        <ToolSection title={t('toolbox.tools.xpathTester.document')}>
          <ToolTextArea
            label={t('toolbox.tools.xpathTester.document')}
            value={documentText}
            onChange={setDocumentText}
            showPaste
            showClear
            rows={10}
            maxLength={TOOLBOX_LIMITS.converterChars}
          />
        </ToolSection>

        {error && <ToolValidationMessage message={error} />}

        {hasResult && (
          <ToolSection title={t('toolbox.tools.xpathTester.matches')}>
            {count > 0 ? (
              <ToolTextArea
                label={t('toolbox.tools.xpathTester.matchCount', { count })}
                value={text}
                readOnly
                rows={10}
              />
            ) : (
              <p className="text-sm text-muted-foreground">
                {t('toolbox.tools.xpathTester.noMatches')}
              </p>
            )}
          </ToolSection>
        )}
      </div>
    </div>
  );
}
