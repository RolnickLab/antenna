import { SUCCESS_TIMEOUT } from 'data-services/constants'
import { CheckIcon, LinkIcon, XIcon } from 'lucide-react'
import { BasicTooltip, Button } from 'nova-ui-kit'
import { useEffect, useState } from 'react'
import { STRING, translate } from 'utils/language'

type CopyState = 'idle' | 'copied' | 'failed'

const LABELS: { [state in CopyState]: STRING } = {
  copied: STRING.COPIED,
  failed: STRING.COPY_LINK_FAILED,
  idle: STRING.COPY_LINK,
}

/**
 * Copies a value, usually a shareable page URL, to the clipboard. The button says when
 * the copy failed, for example on a plain HTTP page where the clipboard is unavailable,
 * so a failed copy does not look like a button that does nothing.
 */
export const CopyLinkButton = ({ value }: { value: string }) => {
  const [state, setState] = useState<CopyState>('idle')

  useEffect(() => {
    if (state === 'idle') {
      return
    }

    const timeout = setTimeout(() => setState('idle'), SUCCESS_TIMEOUT)

    return () => clearTimeout(timeout)
  }, [state])

  const copy = async () => {
    try {
      if (!navigator.clipboard) {
        throw new Error('Clipboard unavailable')
      }
      await navigator.clipboard.writeText(value)
      setState('copied')
    } catch {
      setState('failed')
    }
  }

  const label = translate(LABELS[state])

  return (
    <BasicTooltip asChild content={label}>
      <Button aria-label={label} onClick={copy} size="icon" variant="ghost">
        {state === 'copied' ? <CheckIcon className="w-4 h-4" /> : null}
        {state === 'failed' ? (
          <XIcon className="w-4 h-4 text-destructive" />
        ) : null}
        {state === 'idle' ? <LinkIcon className="w-4 h-4" /> : null}
      </Button>
    </BasicTooltip>
  )
}
