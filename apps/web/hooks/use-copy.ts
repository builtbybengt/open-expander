import { useCallback, useState } from "react"

export function useCopy(resetDelay = 2000) {
  const [isCopied, setIsCopied] = useState(false)

  const copyText = useCallback(
    async (text: string) => {
      await navigator.clipboard.writeText(text)
      setIsCopied(true)
      setTimeout(() => setIsCopied(false), resetDelay)
    },
    [resetDelay],
  )

  return { copyText, isCopied }
}
