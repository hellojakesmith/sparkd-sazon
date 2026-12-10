import { useState, useRef, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Send, Sparkles, Mic, ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { aiService, ChatMessage } from '../services/aiService';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from 'react-i18next';
import ReactMarkdown from 'react-markdown';
import { CoachWorkoutsTabs } from '../components/CoachWorkoutsTabs';
import { spring, staggerContainer as staggerContainerFn, fadeUp as fadeUpFn } from '../lib/motion';

interface Message {
  id: string;
  role: 'user' | 'ai';
  content: string;
}

const SPRING = spring.snappy;
const SOFT_SPRING = spring.smooth;
const staggerContainer = staggerContainerFn(0.06, 0.04);
const fadeUp = fadeUpFn();

const bubbleInLeft = {
  hidden: { opacity: 0, y: 12, x: -10, scale: 0.985 },
  show: {
    opacity: 1,
    y: 0,
    x: 0,
    scale: 1,
    transition: spring.smooth,
  },
};

const bubbleInRight = {
  hidden: { opacity: 0, y: 12, x: 10, scale: 0.985 },
  show: {
    opacity: 1,
    y: 0,
    x: 0,
    scale: 1,
    transition: spring.smooth,
  },
};

function GradientAvatar({ initials, size = 40 }: { initials: string; size?: number }) {
  const ringSize = size + 6;

  return (
    <motion.div
      whileTap={{ scale: 0.94 }}
      transition={SPRING}
      className="rounded-full flex items-center justify-center flex-shrink-0 p-[2px]"
      style={{
        width: ringSize,
        height: ringSize,
        background: 'linear-gradient(135deg, #2F5D50 0%, #7A8F6A 50%, #B06A4E 100%)',
      }}
    >
      <div className="w-full h-full rounded-full bg-[#2F5D50] flex items-center justify-center border-2 border-white shadow-[0_8px_24px_rgba(47,93,80,0.28)]">
        <span className="text-white font-black" style={{ fontSize: size * 0.33 }}>
          {initials}
        </span>
      </div>
    </motion.div>
  );
}

function TypingDots() {
  return (
    <div className="flex items-center gap-1.5">
      {[0, 1, 2].map((i) => (
        <motion.span
          key={i}
          className="w-2 h-2 bg-[#2F5D50] rounded-full opacity-70"
          animate={{ y: [0, -4, 0], opacity: [0.35, 0.9, 0.35], scale: [0.95, 1.08, 0.95] }}
          transition={{
            duration: 1,
            repeat: Infinity,
            ease: 'easeInOut',
            delay: i * 0.12,
          }}
        />
      ))}
    </div>
  );
}

export function AICoach() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const [messages, setMessages] = useState<Message[]>([
    { id: 'welcome', role: 'ai', content: t('coach.welcome') },
  ]);
  const [inputValue, setInputValue] = useState('');
  const [loading, setLoading] = useState(false);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const hasStarted = messages.some((m) => m.role === 'user');

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const buildHistory = (currentMessages: Message[]): ChatMessage[] =>
    currentMessages
      .filter((m) => m.id !== 'welcome')
      .map((m) => ({ role: m.role === 'user' ? 'user' : 'assistant', content: m.content }));

  const handleSend = async () => {
    const text = inputValue.trim();
    if (!text || loading) return;

    const userMessage: Message = { id: `${Date.now()}-user`, role: 'user', content: text };
    setMessages((prev) => [...prev, userMessage]);
    setInputValue('');
    setLoading(true);

    try {
      const history = buildHistory([...messages, userMessage]);
      const response = await aiService.chat(text, history.slice(0, -1));
      setMessages((prev) => [...prev, { id: `${Date.now()}-ai`, role: 'ai', content: response }]);
    } catch {
      setMessages((prev) => [
        ...prev,
        { id: `${Date.now()}-error`, role: 'ai', content: t('coach.errorConnecting') },
      ]);
    } finally {
      setLoading(false);
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  };

  const quickActions = useMemo(
    () => [t('coach.suggestion1'), t('coach.suggestion2'), t('coach.suggestion3')],
    [t],
  );

  const userInitials = user?.firstName
    ? (user.firstName[0] + (user.lastName?.[0] ?? '')).toUpperCase()
    : 'JS';

  return (
    <div className="h-screen flex flex-col bg-[#F5F5F5] overflow-hidden">
      <div className="w-full flex flex-col h-full">
        <CoachWorkoutsTabs />

        <AnimatePresence mode="wait">
          {!hasStarted ? (
            <motion.div
              key="coach-hero-header"
              initial="hidden"
              animate="show"
              exit={{ opacity: 0, y: -12, transition: { duration: 0.18 } }}
              variants={staggerContainer}
              className="px-5 pt-8 pb-4 bg-white border-b border-[#EDE6DF] relative overflow-hidden"
            >
              <motion.div
                className="absolute inset-x-0 top-0 h-24 opacity-80 pointer-events-none"
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={SOFT_SPRING}
                style={{
                  background:
                    'radial-gradient(circle at top left, rgba(47,93,80,0.10), transparent 45%), radial-gradient(circle at top right, rgba(176,106,78,0.08), transparent 40%)',
                }}
              />
              <motion.div variants={fadeUp} className="flex items-center gap-3 relative z-10">
                <motion.div
                  initial={{ scale: 0.9, opacity: 0, rotate: -8 }}
                  animate={{ scale: 1, opacity: 1, rotate: 0 }}
                  transition={SPRING}
                  className="rounded-full p-[2px] flex-shrink-0"
                  style={{
                    background: 'linear-gradient(135deg, #2F5D50 0%, #7A8F6A 50%, #B06A4E 100%)',
                  }}
                >
                  <div className="w-12 h-12 rounded-full bg-[#2F5D50] flex items-center justify-center border-2 border-white shadow-[0_10px_28px_rgba(47,93,80,0.24)]">
                    <Sparkles className="w-5 h-5 text-white" />
                  </div>
                </motion.div>

                <div className="flex-1 min-w-0">
                  <motion.h1
                    variants={fadeUp}
                    className="text-[18px] font-black text-[#1A1A1A] tracking-tight leading-tight"
                  >
                    {t('coach.title')}
                  </motion.h1>
                  <motion.p
                    variants={fadeUp}
                    className="text-[13px] text-[#6B7280] font-medium mt-0.5"
                  >
                    {t('coach.subtitle')}
                  </motion.p>
                </div>

                <Link to="/settings" aria-label="Profile">
                  <GradientAvatar initials={userInitials} size={36} />
                </Link>
              </motion.div>
            </motion.div>
          ) : (
            <motion.div
              key="coach-compact-header"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={SOFT_SPRING}
              className="flex items-center gap-2.5 px-4 py-3 border-b border-[#EDE6DF] bg-white"
            >
              <motion.div
                layout
                className="rounded-full p-[2px] flex-shrink-0"
                style={{
                  background: 'linear-gradient(135deg, #2F5D50 0%, #7A8F6A 50%, #B06A4E 100%)',
                }}
              >
                <div className="w-8 h-8 rounded-full bg-[#2F5D50] flex items-center justify-center border-2 border-white shadow-[0_8px_18px_rgba(47,93,80,0.24)]">
                  <Sparkles className="w-3.5 h-3.5 text-white" />
                </div>
              </motion.div>

              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-black text-[#1A1A1A] leading-tight">{t('coach.title')}</p>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <motion.span
                    className="w-1.5 h-1.5 rounded-full bg-[#2F5D50]"
                    animate={{ scale: [1, 1.25, 1] }}
                    transition={{ duration: 1.6, repeat: Infinity }}
                  />
                  <p className="text-[10px] text-[#ADADAD] font-medium leading-tight">Online</p>
                </div>
              </div>

              <Link to="/settings" aria-label="Profile">
                <GradientAvatar initials={userInitials} size={32} />
              </Link>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.div
          layout
          className="flex-1 overflow-y-auto px-4 py-4 space-y-3"
          initial={false}
        >
          <AnimatePresence initial={false}>
            {messages.map((message) => (
              <motion.div
                key={message.id}
                layout
                variants={message.role === 'user' ? bubbleInRight : bubbleInLeft}
                initial="hidden"
                animate="show"
                exit={{ opacity: 0, scale: 0.98, y: 8 }}
                className={`flex items-end gap-2 ${
                  message.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {message.role === 'ai' && (
                  <motion.div
                    initial={{ scale: 0.8, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={SPRING}
                    className="w-6 h-6 rounded-full bg-[#2F5D50] flex items-center justify-center flex-shrink-0 mb-0.5 shadow-[0_6px_16px_rgba(47,93,80,0.22)]"
                  >
                    <Sparkles className="w-3 h-3 text-white" />
                  </motion.div>
                )}

                <motion.div
                  whileTap={{ scale: 0.992 }}
                  transition={SPRING}
                  className={`relative max-w-[80%] ${message.role === 'user' ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`px-4 py-3 backdrop-blur-[6px] ${
                      message.role === 'user'
                        ? 'bg-[#2F5D50] text-white rounded-[22px] rounded-br-[6px] shadow-[0_8px_24px_rgba(47,93,80,0.25)]'
                        : 'bg-white/95 text-[#1A1A1A] border border-[#EDE6DF] rounded-[22px] rounded-bl-[6px] shadow-[0_6px_20px_rgba(26,26,26,0.06)]'
                    }`}
                  >
                    {message.role === 'ai' ? (
                      <div
                        className="text-[14px] leading-relaxed text-[#1A1A1A] prose prose-sm max-w-none
                        prose-p:my-1 prose-p:leading-relaxed
                        prose-strong:font-bold prose-strong:text-[#1A1A1A]
                        prose-ul:my-1 prose-ul:pl-4 prose-li:my-0.5
                        prose-headings:font-bold prose-headings:text-[#1A1A1A]"
                      >
                        <ReactMarkdown>{message.content}</ReactMarkdown>
                      </div>
                    ) : (
                      <p className="text-[14px] leading-relaxed text-white font-medium">{message.content}</p>
                    )}
                  </div>
                </motion.div>
              </motion.div>
            ))}

            {loading && (
              <motion.div
                key="typing"
                layout
                initial={{ opacity: 0, y: 10, x: -8 }}
                animate={{ opacity: 1, y: 0, x: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={SOFT_SPRING}
                className="flex items-end gap-2 justify-start"
              >
                <div className="w-6 h-6 rounded-full bg-[#2F5D50] flex items-center justify-center flex-shrink-0 mb-0.5 shadow-[0_6px_16px_rgba(47,93,80,0.22)]">
                  <Sparkles className="w-3 h-3 text-white" />
                </div>
                <div className="bg-white border border-[#EDE6DF] rounded-[22px] rounded-bl-[6px] px-4 py-3 shadow-[0_6px_20px_rgba(26,26,26,0.06)]">
                  <TypingDots />
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {messages.length === 1 && !loading && (
            <motion.div
              initial="hidden"
              animate="show"
              variants={staggerContainer}
              className="space-y-2 pt-2"
            >
              <motion.p
                variants={fadeUp}
                className="text-[10px] font-black text-[#6B7280] uppercase tracking-widest px-1"
              >
                {t('coach.quickActions')}
              </motion.p>

              {quickActions.map((action) => (
                <motion.button
                  key={action}
                  variants={fadeUp}
                  whileTap={{ scale: 0.985 }}
                  transition={SPRING}
                  onClick={() => setInputValue(action)}
                  className="w-full bg-white/95 border border-[#EDE6DF] rounded-[18px] px-4 py-3.5 text-left flex items-center justify-between gap-2 shadow-[0_6px_18px_rgba(26,26,26,0.05)]"
                >
                  <span className="text-[14px] font-bold text-[#1A1A1A]">{action}</span>
                  <motion.div whileTap={{ scale: 0.9 }} transition={SPRING}>
                    <ChevronRight className="w-4 h-4 text-[#ADADAD] flex-shrink-0" />
                  </motion.div>
                </motion.button>
              ))}
            </motion.div>
          )}

          <div ref={bottomRef} />
        </motion.div>

        <motion.div
          layout
          className="px-4 py-3 border-t border-[#EDE6DF] bg-white/95 backdrop-blur-md"
          style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 84px)' }}
        >
          <motion.div
            layout
            className="flex items-center gap-2 bg-[#F5F5F5] border border-[#EDE6DF] rounded-full px-4 h-12 focus-within:bg-white focus-within:border-[#2F5D50]/30 shadow-[0_8px_24px_rgba(26,26,26,0.04)]"
            transition={SOFT_SPRING}
          >
            <motion.div whileTap={{ scale: 0.92 }} transition={SPRING}>
              <Mic className="w-[18px] h-[18px] text-[#ADADAD] flex-shrink-0" />
            </motion.div>

            <input
              ref={inputRef}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              placeholder={t('coach.placeholder')}
              disabled={loading}
              className="flex-1 bg-transparent text-[14px] text-[#1A1A1A] placeholder:text-[#ADADAD] outline-none min-w-0"
            />

            <motion.button
              whileTap={inputValue.trim() && !loading ? { scale: 0.9 } : undefined}
              animate={
                inputValue.trim() && !loading
                  ? {
                      scale: 1,
                      boxShadow: '0 10px 24px rgba(47,93,80,0.28)',
                    }
                  : {
                      scale: 1,
                      boxShadow: '0 0 0 rgba(0,0,0,0)',
                    }
              }
              transition={SPRING}
              onClick={handleSend}
              disabled={!inputValue.trim() || loading}
              className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                inputValue.trim() && !loading
                  ? 'bg-[#2F5D50] text-white'
                  : 'bg-[#EDE6DF] text-[#ADADAD]'
              }`}
            >
              <Send className="w-3.5 h-3.5" />
            </motion.button>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}