// src/app/search/page.jsx
"use client";

import { artistSummary } from "@/lib/places";
import CountryFlag from "@/Components/CountryFlag";
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import useLocalText from '@/hooks/useLocalText';
import { useRouter, useSearchParams } from 'next/navigation';
import { addRecent, genres, historyKey, picks } from '@/lib/discovery';
import LibraryCoverImage from '@/Components/LibraryCoverImage';
import { Award, ChevronRight } from 'lucide-react';
import SearchComp from '@/Components/Search';
import useDebouncedSearch from '@/hooks/useDebouncedSearch';
import { ArtistCard } from '@/Components/CardComponents/ArtistsCard';
import { TrackCard } from '@/Components/CardComponents/TracksCard';
import { AlbumCard } from '@/Components/CardComponents/AlbumsCard';
import { PlaylistCard } from '@/Components/CardComponents/PlaylistsCard';
import { UserCard } from '@/Components/CardComponents/UserCard';
import OfficialListCover from '@/Components/OfficialListCover';
import GrooveLoader from '@/Components/GrooveLoader';

export default function SearchPage() {
    return <React.Suspense fallback={<GrooveLoader />}><SearchContent /></React.Suspense>;
}

function SearchContent() {
    const params = useSearchParams();
    return <Explore key={params.toString()} params={params} />;
}

function Explore({ params }) {
    const router = useRouter();
    const [searchTerm, setSearchTerm] = useState(params.get('q') || '');
    const [searchType, setSearchType] = useState(params.get('type') || 'track');
    const [officialLists, setOfficialLists] = useState([]);

    useEffect(() => {
        let active = true;
        fetch('/api/lists')
            .then((r) => (r.ok ? r.json() : null))
            .then((d) => {
                if (active && Array.isArray(d?.lists)) {
                    setOfficialLists(d.lists);
                }
            })
            .catch(() => {});
        return () => { active = false; };
    }, []);

    const [history, setHistory] = useLocalText(historyKey);
    let recent = [];
    try {
        const saved = JSON.parse(history || '[]');
        if (Array.isArray(saved)) recent = saved;
    } catch {}
    const [trending, setTrending] = useState([]);
    const [genre, setGenre] = useState(false);
    const { searchResults, loading, failed } = useDebouncedSearch(searchTerm, searchType, genre, router);

    useEffect(() => {
        fetch('/api/discovery').then(r => r.json()).then(data => {
            if (Array.isArray(data)) setTrending(data);
        }).catch(() => {});
    }, []);

    function handleSearchChange(query, type, byGenre = false) {
        setSearchTerm(query);
        setSearchType(type);
        setGenre(byGenre);
    }

    function saveRecent(list) {
        try { setHistory(JSON.stringify(list)); } catch {}
    }

    // Store completed music searches, never partial keystrokes, profile lookups or pasted links.
    function remember(item) {
        if (!item || !['artist', 'album', 'track'].includes(searchType)) return;
        saveRecent(addRecent(recent, { query: searchTerm.trim(), type: searchType, genre,
            image: item.url || item.image || item.coverArt, title: item.title || item.name }));
    }

    return (
        <div className="min-h-screen text-[var(--theme-fg)] px-4 sm:px-8 pb-36 pt-6 max-w-6xl mx-auto">
            <h1 className="text-4xl sm:text-5xl tracking-tight font-black mb-3">Explore</h1>
            <div className="sticky top-0 z-30 pt-2 pb-4 bg-gradient-to-b from-[var(--theme-bg)] via-[var(--theme-bg)] to-transparent">
                <SearchComp searchType={searchType} initialQuery={searchTerm} handleChange={handleSearchChange}
                    onSubmit={() => remember(searchResults[0])} />
            </div>
            {!searchTerm.trim() && (
                <div className="space-y-7 max-w-4xl mx-auto pt-3">
                    {recent.length > 0 && <section>
                        <div className="flex items-center justify-between mb-3">
                            <h2 className="text-xl font-bold">Recent searches</h2>
                            <button className="text-sm cursor-pointer text-[var(--theme-accent)]" onClick={() => saveRecent([])}>Clear history</button>
                        </div>
                        <div className="flex overflow-x-auto gap-3 pb-2">
                            {recent.map(item => <button key={item.type + item.query} onClick={() => handleSearchChange(item.query, item.type, item.genre)}
                                className="w-24 shrink-0 text-sm cursor-pointer transition active:scale-95">
                                <div className="size-20 mx-auto mb-2"><LibraryCoverImage src={item.image} isCircle={item.type === 'artist'} alt=""/></div>
                                <span className="block truncate font-bold">{item.query}</span>
                                <span className="block text-xs truncate text-[var(--theme-muted)]">{item.title}</span>
                            </button>)}
                        </div>
                    </section>}
                    <section>
                        <h2 className="text-xl font-bold mb-3">{trending.length ? 'Trending artists' : 'Artists to discover'}</h2>
                        <div className="flex gap-2 flex-wrap">
                            {(trending.length ? trending : picks).map((name, i) =>
                                <button key={name} onClick={() => handleSearchChange(name, 'artist')}
                                    className="bg-[var(--theme-surface)] px-4 py-2.5 rounded-full text-sm font-semibold cursor-pointer transition hover:scale-105 active:scale-95">
                                    <span className="text-[var(--theme-accent)] mr-2">{trending.length ? i+1 : '✦'}</span>{name}
                                </button>)}
                        </div>
                        {trending.length > 0 && <p className="text-xs text-[var(--theme-muted)] mt-2">Apple Music’s most played songs · <CountryFlag country="US" /></p>}
                    </section>
                    <section>
                        <h2 className="text-xl font-bold mb-3">Explore by genre</h2>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                            {genres.map(([label, from, to], i) =>
                                <button key={label} onClick={() => handleSearchChange(label, 'artist', true)}
                                    style={{background: `linear-gradient(125deg,${from} 30%,${to})`}}
                                    className="relative isolate overflow-hidden rounded-2xl text-white text-left p-4 h-24 sm:h-28 cursor-pointer font-extrabold text-lg tracking-tight transition hover:scale-[1.03] active:scale-95">
                                    <span aria-hidden="true" className="absolute -right-12 -bottom-12 size-36 rounded-full -z-10 shadow-xl"
                                        style={{background: `repeating-radial-gradient(circle,transparent 0 ${5+i%4}px,#ffffff40 ${6+i%4}px ${7+i%4}px)`}}/>
                                    {label}
                                </button>)}
                        </div>
                    </section>

                    {/* Official Curated Lists Discovery Block */}
                    <div className="w-full pt-6 text-left space-y-3">
                        <div className="flex items-center justify-between">
                            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-widest uppercase text-amber-300">
                                <Award size={13} />
                                <span>Official Curated Lists</span>
                            </span>
                            <Link
                                href="/lists"
                                className="inline-flex items-center gap-1 text-xs font-bold text-[var(--theme-accent)] hover:underline"
                            >
                                <span>Browse all lists</span>
                                <ChevronRight size={13} />
                            </Link>
                        </div>

                        {officialLists.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {officialLists.slice(0, 4).map((list) => (
                                    <Link
                                        key={list.id}
                                        href={`/lists/${list.slug}`}
                                        className="group flex items-center gap-3.5 p-3 rounded-2xl bg-[var(--theme-card)]/80 hover:bg-[var(--theme-card)] border border-[var(--theme-border)] hover:border-amber-400/50 transition shadow-sm"
                                    >
                                        <OfficialListCover
                                            coverImageUrl={list.cover_image_url}
                                            previewCovers={list.preview_covers}
                                            title={list.title}
                                            className="w-14 h-14 rounded-xl shrink-0"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                                                {list.list_type === 'ranked' ? 'Ranked' : 'Curated'} · {list.item_count} items
                                            </div>
                                            <h3 className="text-sm font-black text-[var(--theme-fg)] group-hover:text-amber-300 transition truncate">
                                                {list.title}
                                            </h3>
                                        </div>
                                        <ChevronRight size={15} className="text-[var(--theme-muted)] group-hover:text-amber-300 shrink-0" />
                                    </Link>
                                ))}
                            </div>
                        ) : (
                            <Link
                                href="/lists"
                                className="flex items-center justify-between p-4 rounded-2xl bg-[var(--theme-card)]/60 border border-[var(--theme-border)] hover:border-amber-400/40 transition"
                            >
                                <div>
                                    <div className="text-sm font-bold text-[var(--theme-fg)]">
                                        Explore Official GrooveEstrella Lists
                                    </div>
                                    <div className="text-xs text-[var(--theme-muted)]">
                                        Curated rankings, genre essentials, and artist listening guides.
                                    </div>
                                </div>
                                <ChevronRight size={16} className="text-amber-300 shrink-0" />
                            </Link>
                        )}
                    </div>
                </div>
            )}

            {/* Results Grid */}
            <div key={searchType} className="flex justify-center animate-fade-in pt-3" onClickCapture={event => {
                const target = event.target.closest('[data-result]');
                if (target) remember(searchResults[Number(target.dataset.result)]);
            }}>
                {loading ? (
                    <div className="flex flex-col items-center justify-center py-20">
                        <GrooveLoader size={44} text="Searching catalog..." />
                    </div>
                ) : failed ? (<p role="alert">Search unavailable. Please try again.</p>) : searchResults.length === 0 && searchTerm.trim() ? (
                    <div className="text-center py-20">
                        <span className="text-[var(--theme-muted)] text-sm font-medium">No results found for &quot;{searchTerm}&quot;. Try another search.</span>
                    </div>
                ) : (
                    <div className={
                        searchType === "album" || searchType === "playlist"
                            ? "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3.5 sm:gap-6 justify-items-center w-full max-w-7xl"
                            : "flex flex-col gap-2.5 w-full max-w-2xl md:max-w-7xl md:grid md:grid-cols-3 lg:grid-cols-4 md:gap-6"
                    }>
                        {searchResults.map((track, index) => {
                            const artistsList = track.artists?.map((art) => ({ name: art.name, id: art.id })) || [];
                            const artistsQuery = track.artists?.map(a => a.name).join(' ') || '';
                            return (
                                <div className="contents" data-result={index} key={`${track.id}-${index}`}>
                                    {track.type === "artist" && (
                                        <ArtistCard
                                            url={track.url}
                                            artist={track.title || track.name}
                                            location={artistSummary(track)}
                                            title={track.title}
                                            id={track.id}
                                        />
                                    )}

                                    {track.type === "album" && (
                                        <AlbumCard
                                            id={track.id}
                                            url={track.url}
                                            title={track.title}
                                            artist={artistsList}
                                            trackURI={track.trackURI}
                                            releaseDate={track.releaseDate || track.release_date}
                                            releaseYear={track.releaseYear}
                                        />
                                    )}

                                    {track.type === "track" && (
                                        <TrackCard
                                            url={track.url}
                                            title={track.title}
                                            artist={artistsList}
                                            album={track.album || track.albumTitle || ''}
                                            albumID={track.albumID}
                                            trackId={track.trackId || track.id}
                                        />
                                    )}

                                    {track.type === "playlist" && (
                                        <PlaylistCard
                                            owner={track.owner?.display_name || (typeof track.owner === "string" ? track.owner : "You")}
                                            isPublic={track.public}
                                            spoURL={track.spoURL}
                                            url={track.url}
                                            title={track.title}
                                            trackURI={track.trackURI}
                                            id={track.id}
                                        />
                                    )}

                                    {track.type === "user" && (
                                        <UserCard
                                            id={track.id}
                                            username={track.username}
                                            title={track.title}
                                            name={track.name}
                                            url={track.url}
                                            bio={track.bio}
                                            followers={track.followers}
                                        />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
