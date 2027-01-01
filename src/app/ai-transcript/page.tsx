'use client';
import { useState, useRef, useEffect, KeyboardEvent } from 'react';
import { FormattedResponse } from '@/services/formatting';
import './page.css';

type ChatMessage = {
    sender: 'user' | 'ai';
    message: string;
    blocks?: any[];
    id: number;
};

const initialChat: ChatMessage[] = [
    { 
        id: 1, 
        sender: 'ai', 
        message: "Hello! I'm your AI assistant. How can I help you with your transcript today?" 
    }
];

const AiTranscript = () => {
    const [chat, setChat] = useState<ChatMessage[]>(initialChat);
    const [inputVal, setInputVal] = useState('');
    const [loading, setLoading] = useState(false);
    const chatWindowRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (chatWindowRef.current) {
            chatWindowRef.current.scrollTo({
                top: chatWindowRef.current.scrollHeight,
                behavior: 'smooth',
            });
        }
    }, [chat, loading]); // Added loading as a dependency to scroll when "thinking" appears

    const handleSendMessage = async (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key !== 'Enter' || inputVal.trim() === '' || loading) return;

        const userText = inputVal.trim();
        setInputVal(''); 

        const userMessage: ChatMessage = {
            sender: 'user',
            message: userText,
            id: Date.now(),
        };
        
        const updatedChatWithUser = [...chat, userMessage];
        setChat(updatedChatWithUser);
        setLoading(true);

        try {
            const res = await fetch('/api/ai/ai-transcript', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    history: updatedChatWithUser.map(msg => ({
                        role: msg.sender === 'user' ? 'user' : 'assistant',
                        content: msg.message
                    }))
                }),
            });

            const data = await res.json();
            if (data.error) throw new Error(data.error);

            const aiMessage: ChatMessage = {
                sender: 'ai',
                message: data.response,
                blocks: data.formatted,
                id: Date.now() + 1,
            };
            setChat((prev) => [...prev, aiMessage]);

        } catch (err: any) {
            setChat((prev) => [
                ...prev,
                {
                    sender: 'ai',
                    message: `⚠️ Error generation: ${err.message}. Check terminal logs or API connection.`,
                    id: Date.now() + 2
                }
            ]);
        } finally {
            setLoading(false);
        }
    };

    const renderMessage = (msg: ChatMessage) => {
        if (msg.sender === 'user') {
            return (
                <div className="message-bubble">
                    {msg.message}
                </div>
            );
        }

        // AI messages: render formatted blocks (bullets, bold, headings, etc.)
        if (msg.blocks && msg.blocks.length > 0) {
            return (
                <FormattedResponse text={msg.message} blocks={msg.blocks} />
            );
        }

        return (
            <div className="message-bubble">
                {msg.message}
            </div>
        );
    };

    return (
        <div className='ai-transcript-wrapper'>
            {/* Added Chat Header */}
            <div className="chat-header">
                <div className="header-info">
                    <span className="status-indicator"></span>
                    <h2>Chat Assistant</h2>
                </div>
            </div>

            <div className="chat-block">
                <div className="chat-window" ref={chatWindowRef}>
                    {chat.map((msg) => (
                        <div key={msg.id} className={`message-row ${msg.sender}`}>
                            {renderMessage(msg)}
                        </div>
                    ))}
                    {loading && (
                        <div className="message-row ai processing">
                            <div className="message-bubble thinking-bubble">
                                Llama thinking...
                            </div>
                        </div>
                    )}
                </div>
            </div>
            
            <div className="input-block">
                <input 
                    type="text" 
                    placeholder={loading ? "Waiting for AI..." : "Ask a question about your transcripts..."}
                    value={inputVal}
                    onChange={(e) => setInputVal(e.target.value)}
                    onKeyDown={handleSendMessage} 
                    disabled={loading}
                />
            </div>
        </div>
    );
};

export default AiTranscript;
