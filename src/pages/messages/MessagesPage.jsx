import { useContext, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { AuthContext } from '../../contexts/AuthContext'
import apiCall from '../../utils/apiCall'
import { formatShortDate, formatTime, formatWhen, sulaimaniDate } from '../../utils/format'
import { MESSAGES_READ, onSocket } from '../../utils/socket'
import Avatar from '../../components/ui/display/Avatar'
import Button from '../../components/ui/form/Button'
import ErrorMessage from '../../components/ui/display/ErrorMessage'
import Icon from '../../components/ui/display/Icon'
import ReportButton from '../../components/ui/form/ReportButton'
import Spinner from '../../components/ui/display/Spinner'
import './MessagesPage.css'

const MAX_LENGTH = 2000
const PAGE_SIZE = 20 // conversations per "Show more conversations"

// FR-14: real-time chat between a renter and the owner of a space (one conversation per renter and space).
// /messages lists the conversations; /messages/:conversationId also opens one. On phones only one of
// the two shows at a time. New messages arrive live ('message:new' on the socket, utils/socket.js).
// Messages are always shown as plain text (never as HTML), so nobody can inject code.
export default function MessagesPage() {
  const { conversationId } = useParams()
  const { user } = useContext(AuthContext)

  const [list, setList] = useState({ loaded: false, items: [], total: 0, page: 1, error: '' })
  const [reloadList, setReloadList] = useState(0) // bumped when a message arrives in a conversation not in the list
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState('')
  // The open conversation. `id` says which one the rest belongs to; while it differs, it is loading.
  const [thread, setThread] = useState({ id: null, conversation: null, messages: [], hasMore: false, error: '' })
  const [loadingEarlier, setLoadingEarlier] = useState(false)
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState('')
  const scrollRef = useRef(null) // the box with the messages

  useEffect(() => {
    apiCall('get', '/conversations', null, { page: 1, limit: PAGE_SIZE })
      .then((data) => setList({ loaded: true, items: data.items, total: data.total, page: 1, error: '' }))
      .catch((err) => setList({ loaded: true, items: [], total: 0, page: 1, error: err.message }))
  }, [reloadList])

  // "Show more conversations": the next page, added under the ones shown.
  async function loadMore() {
    setLoadingMore(true)
    setMoreError('')
    try {
      const data = await apiCall('get', '/conversations', null, { page: list.page + 1, limit: PAGE_SIZE })
      // A live message may have moved one of them up already; don't show it twice.
      const shown = new Set(list.items.map((c) => c.id))
      setList({ ...list, items: [...list.items, ...data.items.filter((c) => !shown.has(c.id))], total: data.total, page: list.page + 1 })
    } catch (err) {
      setMoreError(err.message)
    }
    setLoadingMore(false)
  }

  // Open a conversation: its details and latest messages, then mark it read.
  useEffect(() => {
    if (!conversationId) return
    let outdated = false
    Promise.all([apiCall('get', `/conversations/${conversationId}`), apiCall('get', `/conversations/${conversationId}/messages`)])
      .then(([details, page]) => {
        if (outdated) return
        setThread({ id: conversationId, conversation: details.conversation, messages: page.items, hasMore: page.hasMore, error: '' })
        markRead(conversationId, setList)
      })
      .catch((err) => {
        if (!outdated) setThread({ id: conversationId, conversation: null, messages: [], hasMore: false, error: err.message })
      })
    return () => {
      outdated = true
    }
  }, [conversationId])

  // The ids in the list, for the live handler below (which must not read old state).
  const listIds = useRef([])
  useEffect(() => {
    listIds.current = list.items.map((c) => c.id)
  }, [list.items])

  // Live messages, for the open conversation and the list.
  useEffect(() => {
    return onSocket('message:new', ({ conversationId: inConversation, message }) => {
      const isOpen = inConversation === conversationId
      const fromOther = message.senderId !== user.id
      if (isOpen) {
        setThread((current) => (current.id !== inConversation || current.messages.some((m) => m.id === message.id)
          ? current
          : { ...current, messages: [...current.messages, message] }))
        if (fromOther) markRead(inConversation, setList)
      }
      if (!listIds.current.includes(inConversation)) {
        setReloadList((n) => n + 1) // a conversation the list doesn't have yet: load the list again
        return
      }
      setList((current) => {
        const item = current.items.find((c) => c.id === inConversation)
        if (!item) return current
        const updated = {
          ...item,
          lastMessage: { body: message.body, createdAt: message.createdAt, senderId: message.senderId },
          updatedAt: message.createdAt,
          unreadCount: fromOther && !isOpen ? item.unreadCount + 1 : item.unreadCount,
        }
        return { ...current, items: [updated, ...current.items.filter((c) => c.id !== inConversation)] }
      })
    })
  }, [conversationId, user.id])

  // Keep the newest message in view: scroll the chat box (not the page) to the bottom when a chat
  // opens or a newer message arrives. Loading earlier messages doesn't move it.
  const lastMessageId = thread.messages.length > 0 ? thread.messages[thread.messages.length - 1].id : null
  useEffect(() => {
    const box = scrollRef.current
    if (box) box.scrollTop = box.scrollHeight
  }, [lastMessageId, thread.id])

  async function loadEarlier() {
    setLoadingEarlier(true)
    try {
      const page = await apiCall('get', `/conversations/${thread.id}/messages`, null, { before: thread.messages[0].id })
      setThread({ ...thread, messages: [...page.items, ...thread.messages], hasMore: page.hasMore })
    } catch (err) {
      setSendError(err.message)
    }
    setLoadingEarlier(false)
  }

  async function send(event) {
    event.preventDefault()
    const body = text.trim()
    if (!body) return
    setSending(true)
    setSendError('')
    try {
      const data = await apiCall('post', `/conversations/${thread.id}/messages`, { body })
      // The socket may already have delivered it; add it only once.
      setThread((current) => (current.messages.some((m) => m.id === data.message.id) ? current : { ...current, messages: [...current.messages, data.message] }))
      setText('')
    } catch (err) {
      setSendError(err.fields.body || err.message)
    }
    setSending(false)
  }

  // Enter sends; Shift + Enter starts a new line.
  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) send(event)
  }

  const threadLoading = conversationId && thread.id !== conversationId
  const open = thread.id === conversationId ? thread : null

  return (
    <div className={conversationId ? 'page messages-page messages-show-thread' : 'page messages-page'}>
      <h1 className="page-title messages-title">Messages</h1>

      <div className="card messages-layout">
        <section className="messages-list" aria-label="Conversations">
          {!list.loaded && <Spinner />}
          <ErrorMessage message={list.error} />
          {list.loaded && !list.error && list.items.length === 0 && (
            <p className="hint messages-empty">
              No messages yet. To ask an owner something, open their space and press "Message the owner".
            </p>
          )}
          <ul>
            {list.items.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/messages/${c.id}`}
                  className={c.id === conversationId ? 'messages-item messages-item-open' : 'messages-item'}
                  aria-current={c.id === conversationId ? 'page' : undefined}
                >
                  <Avatar user={c.otherPerson} size={44} />
                  <span className="messages-item-text">
                    <span className="messages-item-top">
                      <strong>{c.otherPerson.fullName}</strong>
                      {c.lastMessage && <span className="hint">{formatWhen(c.lastMessage.createdAt)}</span>}
                    </span>
                    <span className="messages-item-space">{c.myRole === 'owner' ? `Your space: ${c.space.title}` : c.space.title}</span>
                    <span className="messages-item-last">
                      {c.lastMessage ? `${c.lastMessage.senderId === user.id ? 'You: ' : ''}${c.lastMessage.body}` : 'No messages yet'}
                    </span>
                  </span>
                  {c.unreadCount > 0 && <span className="messages-unread" aria-label={`${c.unreadCount} unread`}>{c.unreadCount}</span>}
                </Link>
              </li>
            ))}
          </ul>
          {list.items.length < list.total && (
            <div className="messages-more">
              <Button variant="secondary" size="sm" onClick={loadMore} loading={loadingMore}>Show more conversations</Button>
              <ErrorMessage message={moreError} />
            </div>
          )}
        </section>

        <section className="messages-thread" aria-label="Chat">
          {!conversationId && <p className="hint messages-empty">Choose a conversation.</p>}
          {threadLoading && <Spinner />}
          {open && open.error && (
            <div className="messages-empty">
              <ErrorMessage message={open.error} />
            </div>
          )}
          {open && open.conversation && (
            <>
              <header className="messages-thread-head">
                <Link to="/messages" className="btn btn-ghost btn-sm messages-back" aria-label="All conversations">
                  <Icon name="chevronLeft" size={18} />
                </Link>
                <Avatar user={open.conversation.otherPerson} size={40} />
                <div>
                  <Link to={`/users/${open.conversation.otherPerson.id}`}><strong>{open.conversation.otherPerson.fullName}</strong></Link>
                  <span className="hint">
                    {open.conversation.myRole === 'owner' ? 'About your space ' : 'About '}
                    <Link to={`/spaces/${open.conversation.space.id}`}>{open.conversation.space.title}</Link>
                  </span>
                </div>
              </header>

              <div className="messages-scroll" ref={scrollRef}>
                {open.hasMore && (
                  <Button variant="ghost" size="sm" onClick={loadEarlier} loading={loadingEarlier}>Show earlier messages</Button>
                )}
                {open.messages.length === 0 && <p className="hint messages-empty">Say hello, or ask your question.</p>}
                <ol className="messages-bubbles">
                  {open.messages.map((m, i) => {
                    const newDay = i === 0 || sulaimaniDate(m.createdAt) !== sulaimaniDate(open.messages[i - 1].createdAt)
                    const mine = m.senderId === user.id
                    return (
                      <li key={m.id}>
                        {newDay && <span className="messages-day">{formatShortDate(m.createdAt)}</span>}
                        <div className={mine ? 'messages-bubble messages-bubble-mine' : 'messages-bubble'}>
                          <p>{m.body}</p>
                          <span>{formatTime(m.createdAt)}</span>
                        </div>
                        {!mine && <ReportButton targetType="message" targetId={m.id} compact />}
                      </li>
                    )
                  })}
                </ol>
              </div>

              <form className="messages-composer" onSubmit={send}>
                <label htmlFor="messageText" className="sr-only">Your message</label>
                <textarea
                  id="messageText"
                  className="input"
                  rows={1}
                  maxLength={MAX_LENGTH}
                  placeholder="Write a message…"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={handleKeyDown}
                />
                <Button type="submit" loading={sending} spinner disabled={!text.trim()}>Send</Button>
              </form>
              {sendError && <p className="field-error messages-send-error" role="alert">{sendError}</p>}
            </>
          )}
        </section>
      </div>
    </div>
  )
}

// Tells the backend the conversation is read, then clears its count in the list and lets the
// navbar's badge count again.
function markRead(id, setList) {
  apiCall('post', `/conversations/${id}/read`)
    .then(() => {
      setList((current) => ({ ...current, items: current.items.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)) }))
      window.dispatchEvent(new Event(MESSAGES_READ))
    })
    .catch(() => {}) // only the unread count is affected; the next read fixes it
}

