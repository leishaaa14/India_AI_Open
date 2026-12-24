"use client";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { FormEvent, useState } from "react";

type Message = {
  role: "user" | "assistant";
  content: string;
};

type ToolTrace = {
  name: string;
  arguments: unknown;
  result: any;
};

type Preview = {
  confirmation_id: string;
  restaurant: string;
  items: Array<{
    name: string;
    quantity: number;
    price: number;
    subtotal: number;
  }>;
  total: number;
  delivery_address: string;
  eta_minutes: number;
  requires_additional_confirmation: boolean;
  expires_at: string;
};

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: "assistant",
      content:
        "Hello! I'm Twiggy Genie. Tell me what you'd like to eat, your city, dietary preferences or budget, and I'll help you find something.",
    },
  ]);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [traces, setTraces] = useState<ToolTrace[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [highValueConfirmed, setHighValueConfirmed] = useState(false);
  const [orderResult, setOrderResult] = useState<any>(null);
  const [error, setError] = useState("");

  async function sendMessage(event: FormEvent) {
    event.preventDefault();

    const value = input.trim();
    if (!value || loading) return;

    const nextMessages: Message[] = [
      ...messages,
      { role: "user", content: value },
    ];

    setMessages(nextMessages);
    setInput("");
    setLoading(true);
    setError("");
    setOrderResult(null);

    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messages: nextMessages,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Agent request failed.");
      }

      const assistantMessage: Message = {
        role: "assistant",
        content: data.answer,
      };

      setMessages([...nextMessages, assistantMessage]);

      const newTraces: ToolTrace[] = data.toolTrace || [];
      setTraces((previous) => [...previous, ...newTraces]);

      const previewCall = [...newTraces]
        .reverse()
        .find((trace) => trace.name === "preview_order");

      const previewData = previewCall?.result?.data;

      if (
        previewCall?.result?.success === true &&
        previewData?.confirmation_id
      ) {
        setPreview(previewData);
        setHighValueConfirmed(false);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong."
      );
    } finally {
      setLoading(false);
    }
  }

  async function confirmOrder() {
    if (!preview || loading) return;

    if (
      preview.requires_additional_confirmation &&
      !highValueConfirmed
    ) {
      setError("Please confirm the high-value order first.");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const response = await fetch("/api/confirm", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          confirmationId: preview.confirmation_id,
          confirmHighValue: highValueConfirmed,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          typeof data.error === "string"
            ? data.error
            : JSON.stringify(data.error || data)
        );
      }

      setOrderResult(data.result);
      setPreview(null);

      setMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content: "Your order confirmation request was submitted.",
        },
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Order placement failed."
      );
    } finally {
      setLoading(false);
    }
  }

  function clearConversation() {
    setMessages([
      {
        role: "assistant",
        content: "Hello! I'm Twiggy Genie. What would you like to eat?",
      },
    ]);
    setTraces([]);
    setPreview(null);
    setOrderResult(null);
    setError("");
    setInput("");
  }

  return (
    <main className="shell">
      <header className="header">
        <div>
          <div className="brand">
            <span className="brand-icon">T</span>
            <div>
              <h1>Twiggy Genie</h1>
              <p>Your conversational food-ordering assistant</p>
            </div>
          </div>
        </div>
        <div className="live-status">
          <span className="status-dot" />
          Genie assistant
        </div>
      </header>

      <div className="workspace">
        <section className="chat-panel">
          <div className="panel-heading">
            <div>
              <h2>Chat with Genie</h2>
              <p>Discover food, build your cart and place orders.</p>
            </div>
            <button className="clear-button" onClick={clearConversation}>
              New chat
            </button>
          </div>

          <div className="messages">
            {messages.map((message, index) => (
              <div
                key={index}
                className={`message-row ${message.role}`}
              >
                <div className="avatar">
                  {message.role === "assistant" ? "T" : "Y"}
                </div>
                <div className="message-bubble">
                  <span className="message-label">
                    {message.role === "assistant" ? "GENIE" : "YOU"}
                  </span>
                  <div className="message-markdown">
  <ReactMarkdown remarkPlugins={[remarkGfm]}>
    {message.content}
  </ReactMarkdown>
</div>
                </div>
              </div>
            ))}

            {loading && (
              <div className="loading-message">
                <span className="spinner" />
                Genie is working...
              </div>
            )}
          </div>

          {error && (
            <div className="error-box">
              <strong>Request failed</strong>
              <p>{error}</p>
            </div>
          )}

          <form className="composer" onSubmit={sendMessage}>
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Ask Genie to find food..."
              disabled={loading}
            />
            <button type="submit" disabled={loading || !input.trim()}>
              Send
            </button>
          </form>

          <p className="privacy-note">
            Your Groq API key stays on the server.
          </p>
        </section>

        <aside className="side-panel">
          <section className="side-card">
            <div className="side-title">
              <div>
                <h2>Order workspace</h2>
                <p>Review before placing an order.</p>
              </div>
              <span className="workspace-icon">⌑</span>
            </div>

            {!preview && !orderResult && (
              <div className="empty-state">
                <div className="empty-icon">⌑</div>
                <strong>No pending order</strong>
                <p>
                  Ask Genie to find a restaurant and add dishes to your cart.
                  Your order preview will appear here.
                </p>
              </div>
            )}

            {preview && (
              <div className="preview">
                <div className="preview-heading">
                  <span className="preview-tag">ORDER PREVIEW</span>
                  <span className="pending-tag">Awaiting approval</span>
                </div>

                <h3>{preview.restaurant}</h3>

                <div className="items-list">
                  {preview.items.map((item, index) => (
                    <div className="order-item" key={index}>
                      <div>
                        <strong>{item.name}</strong>
                        <span>Qty: {item.quantity}</span>
                      </div>
                      <strong>₹{item.subtotal}</strong>
                    </div>
                  ))}
                </div>

                <div className="total-row">
                  <span>Total</span>
                  <strong>₹{preview.total}</strong>
                </div>

                <div className="delivery-details">
                  <div>
                    <span>Delivery address</span>
                    <strong>{preview.delivery_address}</strong>
                  </div>
                  <div>
                    <span>Estimated delivery</span>
                    <strong>{preview.eta_minutes} minutes</strong>
                  </div>
                </div>

                {preview.requires_additional_confirmation && (
                  <label className="high-value-check">
                    <input
                      type="checkbox"
                      checked={highValueConfirmed}
                      onChange={(event) =>
                        setHighValueConfirmed(event.target.checked)
                      }
                    />
                    I explicitly approve this order above ₹2,000.
                  </label>
                )}

                <button
                  className="confirm-button"
                  onClick={confirmOrder}
                  disabled={
                    loading ||
                    (preview.requires_additional_confirmation &&
                      !highValueConfirmed)
                  }
                >
                  Confirm and place order
                </button>

                <p className="confirmation-note">
                  This action submits the order to the Commerce API.
                  The preview expires after 10 minutes.
                </p>
              </div>
            )}

            {orderResult && (
              <div className="order-success">
                <div className="success-icon">✓</div>
                <span className="preview-tag">ORDER SUBMITTED</span>
                <h3>Order placed successfully</h3>
                <p>Order ID</p>
                <code>{orderResult.result?.data?.order_id || orderResult.data?.order_id || "See tool response"}</code>
                <p>Status: {orderResult.result?.data?.status || orderResult.data?.status || "Submitted"}</p>
              </div>
            )}
          </section>

          <section className="side-card tools-card">
            <div className="side-title">
              <div>
                <h2>Agent activity</h2>
                <p>Live MCP tool execution trace</p>
              </div>
              <span className="tool-count">{traces.length} calls</span>
            </div>

            {traces.length === 0 ? (
              <p className="no-tools">
                Tool calls will appear here when Genie interacts with the
                restaurant and ordering services.
              </p>
            ) : (
              <div className="trace-list">
                {traces.map((trace, index) => (
                  <details className="trace" key={index}>
                    <summary>
                      <span className="trace-check">✓</span>
                      <strong>{trace.name}</strong>
                    </summary>
                    <div className="trace-content">
                      <span>Arguments</span>
                      <pre>{JSON.stringify(trace.arguments, null, 2)}</pre>
                      <span>Result</span>
                      <pre>{JSON.stringify(trace.result, null, 2)}</pre>
                    </div>
                  </details>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      <footer>
        Twiggy Genie · Conversational commerce powered by Groq and MCP
      </footer>

      <style jsx global>{`
        * { box-sizing: border-box; }
        body { margin: 0; background: #f8f6f2; color: #28251f; }
        button, input { font: inherit; }
        button { cursor: pointer; }
        button:disabled { cursor: not-allowed; opacity: .55; }

        .message-markdown {
  line-height: 1.65;
  overflow-wrap: anywhere;
}

.message-markdown p {
  margin: 0 0 12px;
}

.message-markdown strong {
  font-weight: 700;
}

.message-markdown table {
  width: 100%;
  border-collapse: collapse;
  margin: 14px 0;
  font-size: 13px;
  text-align: left;
}

.message-markdown th,
.message-markdown td {
  padding: 10px 12px;
  border: 1px solid #dedede;
}

.message-markdown th {
  font-weight: 700;
  background: #f1f3f5;
}

.message-markdown tr:nth-child(even) {
  background: #f8f9fa;
}

.message-markdown ul,
.message-markdown ol {
  padding-left: 22px;
  margin: 8px 0;
}

.message-markdown li {
  margin-bottom: 5px;
}

        .shell {
          max-width: 1440px;
          margin: auto;
          padding: 26px 34px 20px;
          min-height: 100vh;
        }
        .header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 5px 2px 24px;
          border-bottom: 1px solid #e9e4dc;
        }
        .brand { display: flex; align-items: center; gap: 12px; }
        .brand-icon {
          display: grid; place-items: center;
          width: 45px; height: 45px; border-radius: 14px;
          background: #ed6b37; color: white; font-size: 23px;
          font-weight: 800;
        }
        .brand h1 { margin: 0; font-size: 23px; letter-spacing: -.7px; }
        .brand p { margin: 4px 0 0; color: #817b71; font-size: 13px; }
        .live-status {
          display: flex; align-items: center; gap: 8px;
          color: #5d6758; font-size: 13px;
          background: #edf2e9; padding: 9px 13px; border-radius: 30px;
        }
        .status-dot {
          width: 8px; height: 8px; border-radius: 50%;
          background: #5a9d56;
        }
        .workspace {
          display: grid; grid-template-columns: minmax(0, 1.45fr) minmax(340px, .85fr);
          gap: 22px; padding-top: 24px; align-items: start;
        }
        .chat-panel, .side-card {
          background: #fff; border: 1px solid #ece7df;
          border-radius: 18px;
        }
        .chat-panel {
          min-height: 690px; display: flex; flex-direction: column;
          overflow: hidden;
        }
        .panel-heading, .side-title {
          display: flex; justify-content: space-between;
          align-items: center; gap: 12px;
        }
        .panel-heading {
          padding: 21px 23px; border-bottom: 1px solid #f0ece6;
        }
        h2 { margin: 0; font-size: 16px; }
        .panel-heading p, .side-title p {
          margin: 5px 0 0; font-size: 12px; color: #898277;
        }
        .clear-button {
          border: 1px solid #e9e3db; background: white;
          border-radius: 9px; padding: 8px 12px; color: #625d54;
          font-size: 12px;
        }
        .messages {
          padding: 23px; flex: 1; display: flex;
          flex-direction: column; gap: 18px;
          min-height: 460px; max-height: 570px; overflow-y: auto;
        }
        .message-row { display: flex; gap: 10px; align-items: flex-start; }
        .message-row.user { flex-direction: row-reverse; }
        .avatar {
          flex: 0 0 32px; width: 32px; height: 32px;
          border-radius: 10px; display: grid; place-items: center;
          background: #f1e8df; color: #a95b36; font-weight: 700;
          font-size: 12px;
        }
        .user .avatar { background: #e8eee9; color: #55745c; }
        .message-bubble {
          max-width: 82%; background: #f7f5f1;
          padding: 12px 14px; border-radius: 4px 13px 13px 13px;
        }
        .user .message-bubble {
          background: #fff0e8; border-radius: 13px 4px 13px 13px;
        }
        .message-label {
          color: #a16a4c; font-size: 9px; font-weight: 800;
          letter-spacing: 1px;
        }
        .message-bubble p {
          margin: 6px 0 0; font-size: 13px;
          line-height: 1.65; white-space: pre-wrap;
        }
        .loading-message {
          color: #817b71; display: flex; align-items: center;
          gap: 9px; font-size: 12px; padding-left: 43px;
        }
        .spinner {
          width: 14px; height: 14px; border: 2px solid #eee0d7;
          border-top-color: #e56b3a; border-radius: 50%;
          animation: spin .7s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        .composer {
          display: flex; gap: 9px; padding: 15px 18px;
          border-top: 1px solid #f0ece6;
        }
        .composer input {
          min-width: 0; flex: 1; border: 1px solid #e9e3db;
          padding: 13px 14px; border-radius: 11px; outline: none;
          font-size: 13px; background: #fff;
        }
        .composer input:focus { border-color: #e78a60; }
        .composer button, .confirm-button {
          background: #e86c3a; color: white; border: 0;
          border-radius: 10px; padding: 0 20px;
          font-size: 13px; font-weight: 700;
        }
        .privacy-note {
          text-align: center; color: #aaa398; font-size: 10px;
          margin: 0 0 13px;
        }
        .side-panel { display: flex; flex-direction: column; gap: 17px; }
        .side-card { padding: 19px; }
        .side-title { margin-bottom: 19px; }
        .workspace-icon {
          width: 34px; height: 34px; border-radius: 10px;
          display: grid; place-items: center; background: #f8eee7;
          color: #c66a40; font-size: 21px;
        }
        .empty-state {
          text-align: center; padding: 28px 13px 22px;
          border: 1px dashed #e8e1d8; border-radius: 13px;
        }
        .empty-icon {
          width: 45px; height: 45px; border-radius: 14px;
          background: #f8eee7; color: #c66a40; display: grid;
          place-items: center; font-size: 23px; margin: 0 auto 12px;
        }
        .empty-state strong { font-size: 13px; }
        .empty-state p, .no-tools {
          color: #918a7e; font-size: 11px; line-height: 1.7;
          margin: 7px 0 0;
        }
        .preview-heading {
          display: flex; justify-content: space-between;
          align-items: center; gap: 8px;
        }
        .preview-tag {
          color: #b7643e; font-size: 9px; font-weight: 800;
          letter-spacing: 1px;
        }
        .pending-tag {
          font-size: 9px; background: #fff4df;
          color: #986b25; border-radius: 20px; padding: 6px 8px;
        }
        .preview h3 { font-size: 17px; margin: 13px 0; }
        .items-list { border-top: 1px solid #eee9e1; }
        .order-item {
          display: flex; justify-content: space-between;
          gap: 10px; padding: 12px 0;
          border-bottom: 1px solid #f1eee8; font-size: 12px;
        }
        .order-item div { display: flex; flex-direction: column; gap: 4px; }
        .order-item span { color: #898277; font-size: 10px; }
        .total-row {
          display: flex; justify-content: space-between;
          padding: 15px 0; font-size: 14px;
        }
        .delivery-details {
          background: #f8f6f2; padding: 12px;
          border-radius: 10px; display: grid; gap: 12px;
        }
        .delivery-details div { display: flex; flex-direction: column; gap: 4px; }
        .delivery-details span { font-size: 10px; color: #898277; }
        .delivery-details strong { font-size: 11px; line-height: 1.5; }
        .high-value-check {
          display: flex; gap: 9px; align-items: flex-start;
          margin: 14px 0; font-size: 11px; line-height: 1.5;
          color: #755a36;
        }
        .high-value-check input { margin-top: 2px; }
        .confirm-button {
          width: 100%; padding: 13px; margin-top: 15px;
        }
        .confirmation-note {
          font-size: 10px; color: #938c80;
          line-height: 1.5; text-align: center;
        }
        .tool-count {
          font-size: 10px; background: #f2f1ed;
          border-radius: 20px; padding: 6px 9px; color: #716b60;
        }
        .trace-list { display: flex; flex-direction: column; gap: 8px; }
        .trace {
          border: 1px solid #eee9e2; border-radius: 9px;
          padding: 10px; font-size: 11px;
        }
        .trace summary {
          display: flex; align-items: center; gap: 8px;
          cursor: pointer; list-style: none;
        }
        .trace-check { color: #57965b; font-weight: 800; }
        .trace-content { padding-top: 12px; }
        .trace-content span {
          font-size: 9px; color: #928a7d; font-weight: 700;
          text-transform: uppercase; letter-spacing: .7px;
        }
        .trace pre {
          background: #f8f6f2; padding: 9px;
          border-radius: 7px; overflow: auto;
          font-size: 9px; line-height: 1.5; max-height: 180px;
          white-space: pre-wrap; overflow-wrap: anywhere;
        }
        .error-box {
          margin: 0 18px 12px; padding: 11px;
          border: 1px solid #f1c7bc; background: #fff4f1;
          color: #a34432; border-radius: 9px; font-size: 11px;
        }
        .error-box p { margin: 5px 0 0; line-height: 1.5; }
        .order-success { text-align: center; padding: 16px 0; }
        .success-icon {
          width: 48px; height: 48px; border-radius: 50%;
          display: grid; place-items: center; margin: 0 auto 13px;
          background: #e9f3e8; color: #4f8e50; font-size: 25px;
        }
        .order-success h3 { font-size: 16px; margin: 10px 0; }
        .order-success p { font-size: 11px; color: #817b71; }
        .order-success code {
          display: block; overflow-wrap: anywhere;
          font-size: 10px; background: #f7f5f1;
          padding: 9px; border-radius: 7px;
        }
        footer {
          text-align: center; color: #aaa398;
          font-size: 10px; padding: 22px 0 4px;
        }
        @media (max-width: 850px) {
          .shell { padding: 16px; }
          .workspace { grid-template-columns: 1fr; }
          .chat-panel { min-height: 600px; }
          .messages { min-height: 380px; }
        }
        @media (max-width: 480px) {
          .brand h1 { font-size: 19px; }
          .live-status { font-size: 10px; }
          .panel-heading { padding: 16px; }
          .messages { padding: 16px; }
          .composer { padding: 12px; }
          .composer button { padding: 0 13px; }
        }
      `}</style>
    </main>
  );
}
