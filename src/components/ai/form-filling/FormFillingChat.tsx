"use client";

/**
 * FormFillingChat Component
 * 
 * Chat interface for AI-assisted form filling.
 * Integrates with the main AI transcript chat.
 */

import { useState, useRef, useEffect, KeyboardEvent, MouseEvent, ReactNode, Fragment } from "react";
import { useFormFilling } from "@/hooks/form-filling/useFormFilling";

export interface FormFillingChatProps {
  formId: string;
  onExit: () => void;
}

interface Message {
  text: string;
  isUser: boolean;
  isSystem?: boolean;
}

export default function FormFillingChat({ formId, onExit }: FormFillingChatProps) {
  const {
    session,
    step,
    preview,
    error,
    isLoading,
    startFilling,
    sendMessage,
    submitForm,
    cancelFilling,
    restartFilling,
    canSubmit,
    progress,
  } = useFormFilling();

  const [inputVal, setInputVal] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const welcomeShownRef = useRef(false);
  const successShownRef = useRef(false);

  // Auto-start when formId changes
  useEffect(() => {
    if (formId && !session) {
      startFilling(formId);
    }
  }, [formId, session, startFilling]);

  // Show welcome message when session is initialized (using ref to avoid effect setState)
  useEffect(() => {
    if (session?.formSchema && !welcomeShownRef.current) {
      welcomeShownRef.current = true;
      const firstRequired = session.formSchema.questions.find((q: any) => q.required);
      const welcomeMsg = `📋 **Starting: ${session.formSchema.form.title}**\n\n${session.formSchema.form.description || "No description"}\n\n${firstRequired ? `First question: "${firstRequired.title}"${firstRequired.type !== "short_text" && firstRequired.type !== "paragraph" ? ` (options: ${firstRequired.options.join(", ")})` : ""}` : "No required questions."}\n\nType your answer, or say "fill for me" to auto-generate.`;
      setMessages([{ text: welcomeMsg, isUser: false, isSystem: true }]);
    }
  }, [session?.formSchema]);

  // Handle submission success
  useEffect(() => {
    if (session?.step === "complete" && !successShownRef.current) {
      successShownRef.current = true;
      setMessages((prev) => [...prev, { text: "✅ Form submitted successfully!", isUser: false, isSystem: true }]);
      setTimeout(() => onExit(), 2000);
    }
  }, [session?.step, onExit]);

  // Scroll to bottom on new messages
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Handle form submission
  const handleSubmit = async () => {
    if (!canSubmit || isLoading) return;
    
    await submitForm();
    // Check if submission was successful by checking session step
    // The submitForm updates session state, so we check after a tick
    setTimeout(() => {
      // This will be handled by the session state update
    }, 100);
  };

  // Handle user input
  const handleSend = async (e?: KeyboardEvent<HTMLInputElement> | MouseEvent<HTMLButtonElement>) => {
    if (e && "key" in e && e.key !== "Enter") return;
    if (!inputVal.trim() || isLoading) return;

    const userText = inputVal.trim();
    setInputVal("");
    setMessages((prev) => [...prev, { text: userText, isUser: true }]);

    await sendMessage(userText);
    // Response is added by sendMessage via setSession -> preview
  };

  // Quick action buttons
  const quickActions = [
    { label: "Preview", action: () => sendMessage("preview"), disabled: step !== "collecting" && step !== "preview" },
    { label: "Submit", action: handleSubmit, disabled: !canSubmit || step !== "preview" },
    { label: "Restart", action: restartFilling, disabled: step === "idle" },
    { label: "Cancel", action: () => { cancelFilling(); onExit(); }, disabled: step === "idle" },
  ];

  if (!session) {
    return (
      <div className="form-filling-chat loading">
        <div className="chat-window">
          <div className="message system">Loading form...</div>
        </div>
      </div>
    );
  }

  return (
    <div className="form-filling-chat">
      {/* Header */}
      <div className="chat-header">
        <div className="header-info">
          <span className={`status-indicator ${step === "complete" ? "success" : step === "error" ? "error" : ""}`}></span>
          <div>
            <h3>{session.formSchema?.form.title || "Form Filling"}</h3>
            <span className="progress-badge">
              {progress.requiredAnswered}/{progress.requiredTotal} required • {progress.answered}/{progress.total} total
            </span>
          </div>
        </div>
        <button className="close-btn" onClick={() => { cancelFilling(); onExit(); }} aria-label="Exit form filling">
          ✕
        </button>
      </div>

      {/* Chat Window */}
      <div className="chat-window" role="log" aria-live="polite">
        {messages.map((msg, i) => (
          <div key={i} className={`message ${msg.isUser ? "user" : "assistant"} ${msg.isSystem ? "system" : ""}`}>
            <div className="message-content">{formatMessage(msg.text)}</div>
          </div>
        ))}
        
        {isLoading && (
          <div className="message assistant thinking">
            <div className="thinking-dots"><span></span><span></span><span></span></div>
          </div>
        )}

        <div ref={chatEndRef} />
      </div>

      {/* Preview Panel */}
      {preview && step === "preview" && (
        <div className="preview-panel">
          <div className="preview-header">
            <h4>📋 Review Before Submit</h4>
            <span className={canSubmit ? "ready" : "not-ready"}>
              {canSubmit ? "✅ Ready" : "❌ Incomplete"}
            </span>
          </div>
          <div className="preview-items">
            {preview.items.map((item, i) => (
              <div key={item.questionId} className={`preview-item ${item.source}`}>
                <div className="preview-question">
                  <span className="q-number">{i + 1}.</span>
                  <span className="q-title">{item.title}</span>
                  <span className={`q-badge ${item.required ? "required" : "optional"}`}>
                    {item.required ? "Required" : "Optional"}
                  </span>
                </div>
                <div className="preview-answer">
                  <span className="answer-value">{item.displayValue}</span>
                  <span className={`source-badge ${item.source}`}>
                    {getSourceIcon(item.source)} {getSourceLabel(item.source)}
                    {item.confidence !== undefined && ` (${Math.round(item.confidence * 100)}%)`}
                  </span>
                </div>
              </div>
            ))}
          </div>
          {preview.warnings.length > 0 && (
            <div className="preview-warnings">
              {preview.warnings.map((w, i) => (
                <div key={i} className="warning">⚠️ {w}</div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Error Panel */}
      {error && step === "error" && (
        <div className="error-panel">
          <div className="error-message">❌ {error}</div>
          <div className="error-actions">
            <button onClick={restartFilling}>Try Again</button>
            <button onClick={() => { cancelFilling(); onExit(); }}>Exit</button>
          </div>
        </div>
      )}

      {/* Input Area */}
      <div className="input-area">
        <div className="quick-actions">
          {quickActions.map((action, i) => (
            <button
              key={i}
              onClick={action.action}
              disabled={action.disabled || isLoading}
              className={action.disabled ? "disabled" : ""}
            >
              {action.label}
            </button>
          ))}
        </div>
        <div className="input-wrapper">
          <input
            type="text"
            value={inputVal}
            onChange={(e) => setInputVal(e.target.value)}
            onKeyDown={handleSend}
            placeholder={getPlaceholder(step, isLoading)}
            disabled={isLoading || step === "complete" || step === "error"}
            autoFocus
          />
          <button
            className="send-btn"
            onClick={handleSend}
            disabled={!inputVal.trim() || isLoading || step === "complete" || step === "error"}
            aria-label="Send"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <line x1="22" y1="2" x2="11" y2="13"></line>
              <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
            </svg>
          </button>
        </div>
        <div className="input-hints">
          <kbd>Enter</kbd> Send &nbsp;|&nbsp; 
          <kbd>preview</kbd> Review &nbsp;|&nbsp; 
          <kbd>submit</kbd> Confirm &nbsp;|&nbsp; 
          <kbd>fill for me</kbd> Auto-generate
        </div>
      </div>
    </div>
  );
}

/**
 * Format message text with basic markdown
 */
function formatMessage(text: string): ReactNode {
  // Simple markdown-like formatting
  const lines = text.split("\n");
  return (
    <Fragment>
      {lines.map((line, i) => (
        <Fragment key={i}>
          {line.startsWith("  • ") ? (
            <div className="bullet-point">{line}</div>
          ) : line.startsWith("**") && line.endsWith("**") ? (
            <div className="bold-line">{line.replace(/\*\*/g, "")}</div>
          ) : (
            <div>{line}</div>
          )}
          {i < lines.length - 1 && <br />}
        </Fragment>
      ))}
    </Fragment>
  );
}

function getSourceIcon(source: string): string {
  switch (source) {
    case "user": return "👤";
    case "inferred": return "🤖";
    case "default": return "⚙️";
    case "skipped": return "⏭️";
    default: return "❓";
  }
}

function getSourceLabel(source: string): string {
  switch (source) {
    case "user": return "You provided";
    case "inferred": return "AI inferred";
    case "default": return "Placeholder";
    case "skipped": return "Skipped";
    default: return "Unknown";
  }
}

function getPlaceholder(step: string, isLoading: boolean): string {
  if (isLoading) return "Processing...";
  if (step === "complete") return "Form submitted!";
  if (step === "error") return "Error occurred";
  if (step === "preview") return "Type 'submit' to confirm, or 'restart' to change answers";
  return "Type your answer, 'preview', 'submit', 'fill for me', or 'cancel'...";
}