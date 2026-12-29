/** チャット欄の1つのやり取り。answer が無い間は、返事を待っている。 */
export type SideTalk = { id: string; question: string; answer?: string; isFailed?: boolean }

/** 履歴に残す、ひとまとまりの話。sessions は、この話をした画面（セッション）の id。 */
export type SideChat = { id: string; sessions: string[]; updatedAt: number; talks: SideTalk[] }

/** 履歴の一覧の1行。 */
export type SideRow = { id: string; title: string; updatedAt: number; isHere: boolean }

/** チャット欄に出しているもの。list は履歴の一覧。 */
export type SideView = { kind: 'talk' | 'list'; isAll: boolean; rows: SideRow[]; deleting: string; note: string }

declare module 'claude-code' {
  interface PluginState {
    'side-chat': {
      talks: Shaped<SideTalk[]>
      isChatOpen: Shaped<boolean>
      /** 書いている途中の答え。id は、その質問の id。 */
      draft: Shaped<{ id: string; text: string }>
      /** チャット欄で使うモデル。空のときは本編と同じ。 */
      model: Shaped<string>
      /** モデル選択の画面を出しているか。 */
      isPicking: Shaped<boolean>
      /** チャット欄で使う effort。空のときは本編と同じ。 */
      effort: Shaped<string>
      /** 直前にコピーのボタンを押した場所（押していなければ空）。 */
      copied: Shaped<string>
      /** チャット欄を出している場所。side は会話の右、above は会話のすぐ下（入力欄の上）。本人が選ぶ。 */
      seat: Shaped<'side' | 'above'>
      /** 入力欄の上に出しているとき、最新から何行さかのぼって見ているか。 */
      back: Shaped<number>
      chatId: Shaped<string>
      view: Shaped<SideView>
    }
  }
}
