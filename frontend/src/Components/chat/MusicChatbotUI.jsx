import Signal from "../Signal";
import ReadAloud from "./ReadAloud";
import Link from "next/link";
import React, { useState, useRef, useEffect } from 'react';
import { ArrowLeft, Send, Music, Heart, Zap, Coffee, ChevronDown, ChevronUp } from 'lucide-react';
import { getMoodSuggestions } from '../../lib/chatAPI';
import { getSpotifyToken, fetchSpotifyData } from '../../hooks/useSpotify';
import { TrackCard } from '../CardComponents/TracksCard';
import DiscLoader from '../DiscLoader';

const getSentAudio = () => typeof window !== 'undefined' ? new Audio('/audio/message-send.wav') : null;
const getReceiveAudio = () => typeof window !== 'undefined' ? new Audio('/audio/message-receive.mp3') : null;

const MusicChatbot = () => {

    async function getDataforCard(track) {
        const t = await getSpotifyToken();
        const data = await fetchSpotifyData(track, t);
        return data;
    }

    const [messages, setMessages] = useState([
        {
            type: 'bot',
            content: "I’m Estrella. Give me a scene, like a quiet desk at midnight or a kitchen dance party. I’ll pick the first few songs.",
            timestamp: new Date()
        }
    ]);
    const [inputText, setInputText] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showSuggestions, setShowSuggestions] = useState(true);
    const thread = useRef(null);
    useEffect(() => {
        const list = thread.current;
        if (!list || messages.length === 1) return;
        const last = list.lastElementChild;
        list.scrollTo({
            top: last.offsetTop - 16,
            behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
        });
    }, [messages, isLoading]);

    const moodSuggestions = [
        { text: "I'm feeling sad and need comfort", icon: <Heart className="w-4 h-4" /> },
        { text: "I need energy for my workout", icon: <Zap className="w-4 h-4" /> },
        { text: "Looking for chill study music", icon: <Coffee className="w-4 h-4" /> },
        { text: "Want something romantic", icon: <Heart className="w-4 h-4 text-red-400" /> },
        { text: "Need party vibes!", icon: <Music className="w-4 h-4" /> }
    ];

    const handleSendMessage = async (messageText = inputText) => {
        if (isLoading || !messageText.trim()) return;

        const userMessage = {
            type: 'user',
            content: messageText.trim(),
            timestamp: new Date()
        };

        setMessages(prev => [...prev, userMessage]);
        setInputText('');
        setShowSuggestions(false);
        setIsLoading(true);

        // Play sent sound
        try { 
            const a = getSentAudio();
            if (a) { a.currentTime = 0; a.play().catch(() => {}); }
        } catch (e) { }

        try {
            const data = await getMoodSuggestions(messageText.trim());


            if (!data) throw new Error('No response from API');

            const botMessage = {
                type: 'bot',
                content: data.bot_message || "Here are some suggestions based on your mood.",
                timestamp: new Date(),
                songs: data.recommended_songs || [],
                followUp: data.follow_up || '',
                analysis: data.analysis || { emotions: [data.mood] },
                genres: data.genres || [],
                confidence: data.analysis?.confidence || null,
                activities: data.analysis?.activities || [],
                randomizationSeed: data.randomization_seed || null
            };

            // Editorial picks link straight to search, even if the catalog is offline.
            if (!data.curated) {
                botMessage.tracks = await Promise.all(botMessage.songs.map(getDataforCard));
            }

            setMessages(prev => [...prev, botMessage]);

            // Play receive sound
            try { 
                const a = getReceiveAudio();
                if (a) { a.currentTime = 0; a.play().catch(() => {}); }
            } catch (e) {
                console.log(e);
            }
        } catch (error) {
            const fallbackResponse = {
                type: 'bot',
                content: "Couldn't reach the music mood engine. Here's something calming meanwhile:",
                timestamp: new Date(),
                songs: ["Explosions in the Sky – Your Hand in Mine", "Bon Iver – Holocene", "Tycho – Awake"],
                followUp: "Try again in a bit?",
            };

            setMessages(prev => [...prev, fallbackResponse]);

            // Play receive sound
            try { 
                const a = getReceiveAudio();
                if (a) { a.currentTime = 0; a.play().catch(() => {}); }
            } catch (e) {
                console.log(e);
            }
        } finally {
            setIsLoading(false);
        }
    };

    const handleKeyPress = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSendMessage();
        }
    };

    return (
        <div className="h-[calc(100dvh-5.5rem-env(safe-area-inset-bottom))] lg:h-dvh bg-[var(--theme-bg)] text-[var(--theme-fg)] flex flex-col max-w-3xl mx-auto transition-colors duration-300">
            {/* Header */}
            <div className="bg-[var(--theme-card)]/80 backdrop-blur-md border-b border-[var(--theme-border)] px-4 py-3 flex items-center justify-between shrink-0">
                <div className="flex items-center gap-2">
                    <Signal active={isLoading} />
                    <div>
                        <h2 className="text-[var(--theme-fg)] font-bold text-xl tracking-tight">Estrella</h2>
                        <p className="text-xs text-[var(--theme-muted)]">Your AI music guide</p>
                    </div>
                </div>

                <button
                    className="text-[var(--theme-fg)] cursor-pointer hover:text-[var(--theme-accent)] transition-colors active:scale-90 rounded-full p-2"
                    onClick={() => window.location.href = "/?explore=true"}
                    title="Go Home"
                >
                    <ArrowLeft size={22} />
                </button>
            </div>

            {/* Messages */}
            <div ref={thread} role="log" aria-label="Conversation" className="relative flex-1 min-h-0 overflow-y-auto px-4 py-6 space-y-5">
                {messages.map((message, index) => (
                    <div key={index} className={`text-sm ${message.type === 'user' ? 'text-right' : 'text-left'}`}>
                        <div className={`groove-enter inline-block px-4 py-3 rounded-3xl leading-relaxed max-w-[94%] ${message.type === 'user'
                            ? 'ml-auto bg-[var(--theme-accent-bg)] text-[var(--theme-accent-fg)] rounded-br-none shadow-md font-medium'
                            : 'bg-[var(--theme-card)] text-[var(--theme-fg)] rounded-bl-md'
                            }`}>
                            <p className="text-base">{message.content}</p>
                            {message.type === 'bot' && <ReadAloud text={[message.content, ...(message.songs || [])].join(". ")} />}

                            {/* Recommended Songs */}
                            {message.songs?.length > 0 && (
                                <div className="mt-3 text-[var(--theme-fg)]">
                                    <p className="text-sm font-medium text-[var(--theme-fg)] mb-3 flex items-center gap-2">
                                        <Music className="w-4 h-4 text-[var(--theme-accent)]" />
                                        Recommended Songs ({message.songs.length})
                                    </p>

                                    {/* Grid Layout for Track Cards */}
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-132 overflow-x-auto">
                                        {message.tracks?.map((track, i) => (
                                            <div key={i} className="min-w-0">
                                                <TrackCard
                                                    trackId={track.trackId}
                                                    url={track.url}
                                                    title={track.title}
                                                    artist={track.artists?.map((artist) => ({ name: artist.name, id: artist.id }))}
                                                    spoURL={track.spoURL}
                                                    YTURL={"https://youtube.com/search?query=" + encodeURIComponent(track.title + " - " + track.artists)}
                                                    popularity={track.popularity}
                                                    explicit={track.explicit}
                                                    trackURI={track.trackURI}
                                                    albumID={track.albumID}
                                                />
                                            </div>
                                        ))}
                                    </div>

                                    {/* Fallback: Show song names if TrackCard data is not available */}
                                    {!message.tracks?.length && (
                                        <div className="space-y-1">
                                            {message.songs.slice(0, 5).map((song, i) => (
                                                <div key={i} className="flex items-center gap-2 text-sm">
                                                    <Music className="w-3 h-3 text-[var(--theme-accent)] flex-shrink-0" />
                                                    <Link href={`/search?q=${encodeURIComponent(song.replace(" – ", " "))}`} className="py-2 text-left hover:underline">{song}</Link>
                                                </div>
                                            ))}
                                            {message.songs.length > 5 && (
                                                <p className="text-xs text-[var(--theme-muted)] mt-2">
                                                    +{message.songs.length - 5} more songs
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {/* Follow Up */}
                            {message.followUp && (
                                <div className="mt-3 text-sm text-[var(--theme-muted)]">
                                    {message.followUp}
                                </div>
                            )}

                            {message.analysis && (
                                <details className="mt-3 text-xs text-[var(--theme-muted)]">
                                    <summary className="cursor-pointer font-medium">How I picked these</summary>
                                    <div className="mt-2 space-y-1">
                                        {message.analysis.emotions?.length > 0 && <p>Mood · {message.analysis.emotions.join(", ")}</p>}
                                        {message.activities?.length > 0 && <p>Activity · {message.activities.join(", ")}</p>}
                                        {message.genres?.length > 0 && <p>Genres · {message.genres.map(g => g.replaceAll("_", " ")).join(", ")}</p>}
                                        {message.confidence != null && <p>Match confidence · {Math.round(message.confidence * 100)}%</p>}
                                        {message.randomizationSeed && <p>Seed · {message.randomizationSeed}</p>}
                                    </div>
                                </details>
                            )}
                        </div>
                        <div suppressHydrationWarning className="text-[10px] text-[var(--theme-muted)] mt-1">
                            {message.timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </div>
                    </div>
                ))}

                {isLoading && (
                    <div className="text-left">
                        <div className="inline-block bg-[var(--theme-card)] text-[var(--theme-fg)] border border-[var(--theme-border)] px-4 py-2 rounded-lg rounded-bl-none shadow-sm">
                            <div className="flex items-center gap-2">
                                <DiscLoader size={16} />
                                <span className="text-sm">Finding perfect songs for you...</span>
                            </div>
                        </div>
                    </div>
                )}


            </div>

            {/* Sticky Bottom Container */}
            <div className="shrink-0 bg-[var(--theme-card)]/80 backdrop-blur-md border-t border-[var(--theme-border)]">
                {/* Start with a scene */}
                <div className={`transition-all duration-300 ease-in-out overflow-hidden ${showSuggestions ? 'opacity-100' : 'hidden'
                    }`}>
                    <div className="p-3 border-b border-[var(--theme-border)]">
                        <p className="text-xs text-[var(--theme-muted)] mb-2 font-medium">Start with a scene</p>
                        <div className="flex overflow-x-auto gap-2">
                            {moodSuggestions.map((s, i) => (
                                <button
                                    key={i}
                                    onClick={() => handleSendMessage(s.text)}
                                    disabled={isLoading}
                                    className="flex shrink-0 items-center gap-1 px-3 py-2 bg-[var(--theme-surface)] text-[var(--theme-fg)] border border-[var(--theme-border)] rounded-full text-xs hover:bg-[var(--theme-card)] transition-colors transform hover:scale-105 active:scale-95 cursor-pointer"
                                >
                                    {s.icon}
                                    {s.text}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Input Box */}
                <div className="p-3">
                    <div className="flex items-center gap-2">
                        <button
                            aria-label="Toggle suggestions"
                            aria-expanded={showSuggestions}
                            onClick={() => setShowSuggestions(prev => !prev)}
                            className="text-[var(--theme-muted)] hover:text-[var(--theme-fg)] transition-colors p-2 hover:bg-[var(--theme-surface)] rounded-lg cursor-pointer"
                        >
                            {showSuggestions ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                        <input
                            type="text"
                            value={inputText}
                            onChange={(e) => setInputText(e.target.value)}
                            onKeyPress={handleKeyPress}
                            placeholder="Tell me how you're feeling..."
                            className="min-w-0 flex-1 px-4 py-3 bg-[var(--theme-surface)] border border-[var(--theme-border)] text-[var(--theme-fg)] text-base rounded-full focus:outline-none focus:ring-2 focus:ring-[var(--theme-accent)] placeholder-[var(--theme-muted)] font-medium"
                            disabled={isLoading}
                        />
                        <button
                            aria-label="Send message"
                            onClick={() => handleSendMessage()}
                            disabled={isLoading || !inputText.trim()}
                            className="bg-[var(--theme-accent-bg)] text-[var(--theme-accent-fg)] p-3 rounded-full hover:opacity-90 disabled:opacity-50 transition-colors cursor-pointer shadow-sm"
                        >
                            <Send className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MusicChatbot;