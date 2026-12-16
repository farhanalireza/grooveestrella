// src/app/library/page.jsx
"use client";

import { artistSummary } from "@/lib/places";
import CountryFlag from "@/Components/CountryFlag";
import { art } from "@/lib/listening";
import React, { useEffect, useState, useMemo, useCallback, useTransition, Suspense } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  Music, Disc, Users, Heart, FolderHeart, Trash2, ArrowRight, ArrowUpRight,
  Plus, UploadCloud, Layers, LayoutGrid, List
} from 'lucide-react';
import { toast } from '@/lib/toast';

const ImportPlaylistModal = dynamic(() => import('@/Components/ImportPlaylistModal'), { ssr: false });
import PlaylistCover from '@/Components/PlaylistCover';
import LibraryTouchSlider from '@/Components/LibraryTouchSlider';
import LibraryCoverImage, { FALLBACK_COVER_SVG } from '@/Components/LibraryCoverImage';
import DiscLoader from '@/Components/DiscLoader';
import { useSupabaseAuth } from '@/contexts/SupabaseAuthContext';

function LibraryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user, loading: authLoading, isConfigured } = useSupabaseAuth();
  const [isPending, startTransition] = useTransition();
  const [navigatingId, setNavigatingId] = useState(null);

  useEffect(() => {
    if (!authLoading && !user && isConfigured) {
      const currentQuery = searchParams.toString();
      const returnUrl = `/library${currentQuery ? `?${currentQuery}` : ''}`;
      router.push(`/login?returnTo=${encodeURIComponent(returnUrl)}`);
    }
  }, [user, authLoading, isConfigured, router, searchParams]);
  const requested = searchParams.get('tab');
  const activeTab = ['songs', 'albums', 'artists', 'playlists'].includes(requested) ? requested : 'songs';
  const [viewMode, setViewMode] = useState('slider'); // 'slider' | 'grid' | 'list'
  const [sliderIndex, setSliderIndex] = useState(0);

  const [songs, setSongs] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [artists, setArtists] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [customPlaylists, setCustomPlaylists] = useState([]);


  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [newPlName, setNewPlName] = useState('');
  const [newPlDesc, setNewPlDesc] = useState('');

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'journal') {
      router.replace('/journal');
      return;
    }
  }, [searchParams, router]);

  const loadData = useCallback(() => {
    try {
      setSongs(JSON.parse(localStorage.getItem('savedSongs') || '[]'));
      setAlbums(JSON.parse(localStorage.getItem('savedAlbums') || '[]'));
      setArtists(JSON.parse(localStorage.getItem('savedArtists') || '[]'));
      setPlaylists(JSON.parse(localStorage.getItem('savedPlaylists') || '[]'));
      setCustomPlaylists(JSON.parse(localStorage.getItem('customPlaylists') || '[]'));


      const savedView = localStorage.getItem('groove_library_view_mode');
      if (savedView === 'slider' || savedView === 'grid' || savedView === 'list') {
        setViewMode(savedView);
      }
    } catch (_) {}

  }, []);

  useEffect(() => {
    loadData();

    const refreshCollection = () => {
      loadData();
    };

    window.addEventListener('storage', refreshCollection);
    window.addEventListener('focus', refreshCollection);
    return () => {
      window.removeEventListener('storage', refreshCollection);
      window.removeEventListener('focus', refreshCollection);
    };
  }, [loadData]);

  const handleChangeViewMode = (mode) => {
    setViewMode(mode);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('groove_library_view_mode', mode);
      } catch (_) {}
    }
  };

  // Reset slider index whenever active tab changes
  useEffect(() => {
    setSliderIndex(0);
  }, [activeTab]);

  const handleClearItem = (key, id, listSetter) => {
    let storageKey = '';
    let itemTitle = 'Item';
    if (key === 'songs') {
      storageKey = 'savedSongs';
    } else if (key === 'albums') {
      storageKey = 'savedAlbums';
    } else if (key === 'artists') {
      storageKey = 'savedArtists';
    } else if (key === 'playlists') {
      storageKey = 'savedPlaylists';
    }

    try {
      const items = JSON.parse(localStorage.getItem(storageKey) || '[]');
      const target = items.find(item => {
        if (key === 'songs') return item.trackId === id || item.trackURI === id || item.id === id;
        return item.id === id;
      });
      if (target) {
        itemTitle = target.title || target.name || 'Item';
      }

      const updated = items.filter(item => {
        if (key === 'songs') return item.trackId !== id && item.trackURI !== id && item.id !== id;
        return item.id !== id;
      });
      localStorage.setItem(storageKey, JSON.stringify(updated));
      listSetter(updated);
      setSliderIndex((prev) => Math.max(0, Math.min(prev, updated.length - 1)));
      toast.info(`"${itemTitle}" removed from library.`);
    } catch (_) {}
  };

  const handleDeleteCustomPlaylist = (id) => {
    try {
      const custom = JSON.parse(localStorage.getItem('customPlaylists') || '[]');
      const target = custom.find(p => p.id === id);
      const updated = custom.filter(p => p.id !== id);
      localStorage.setItem('customPlaylists', JSON.stringify(updated));
      setCustomPlaylists(updated);
      toast.info(`Playlist "${target?.name || 'Custom'}" removed.`);
    } catch (_) {}
  };

  // Combine regular and custom playlists
  const allPlaylists = useMemo(() => {
    return [
      ...customPlaylists.map(p => ({ ...p, isCustom: true })),
      ...playlists
    ];
  }, [playlists, customPlaylists]);

  // Current list based on active tab
  const currentList = useMemo(() => {
    if (activeTab === 'songs') return songs;
    if (activeTab === 'albums') return albums;
    if (activeTab === 'artists') return artists;
    if (activeTab === 'playlists') return allPlaylists;
    return [];
  }, [activeTab, songs, albums, artists, allPlaylists]);

  const tabs = [
    { id: 'songs', label: 'Songs', count: songs.length, icon: Music },
    { id: 'albums', label: 'Albums', count: albums.length, icon: Disc },
    { id: 'artists', label: 'Artists', count: artists.length, icon: Users },
    { id: 'playlists', label: 'Playlists', count: allPlaylists.length, icon: Heart },
  ];

  // Helper functions to normalize item properties across types
  const getItemTitle = useCallback((item) => {
    return item?.title || item?.name || 'Untitled';
  }, []);

  const getItemSubtitle = useCallback((item) => {
    if (activeTab === 'songs') {
      if (Array.isArray(item?.artist)) return item.artist.map(a => a.name).join(', ');
      return item?.artist || 'Unknown Artist';
    }
    if (activeTab === 'albums') {
      if (Array.isArray(item?.artist)) return item.artist.map(a => a.name).join(', ');
      return item?.artist || 'Various Artists';
    }
    if (activeTab === 'artists') {
      const place = artistSummary(item);
      return place ? <CountryFlag country={place} /> : 'Artist Profile';
    }
    if (activeTab === 'playlists') {
      if (item?.isCustom) {
        return `${item.tracks?.total || item.tracks?.items?.length || 0} songs · Custom Playlist`;
      }
      return `By ${item?.owner?.display_name || (typeof item?.owner === 'string' ? item.owner : 'Spotify')}`;
    }
    return '';
  }, [activeTab]);

  const getItemImage = useCallback((item, size = 'large') => {
    if (!item) return FALLBACK_COVER_SVG;

    if (Array.isArray(item.images) && item.images.length > 0) {
      if (size === 'small') {
        const smallUrl = item.images[item.images.length - 1]?.url || item.images[0]?.url;
        if (smallUrl) return smallUrl;
      } else if (size === 'medium') {
        const medUrl = item.images[1]?.url || item.images[0]?.url;
        if (medUrl) return medUrl;
      }
      return item.images[0]?.url || FALLBACK_COVER_SVG;
    }

    const direct = art(item) || item.album?.images?.[0]?.url;
    if (direct && typeof direct === 'string' && !direct.includes('placehold.co')) {
      return direct;
    }
    return FALLBACK_COVER_SVG;
  }, []);

  const getItemHref = useCallback((item) => {
    if (!item) return '#';
    if (activeTab === 'songs') {
      const trackId = item.trackId || item.id || (item.trackURI ? item.trackURI.split(':').pop() : null);
      return trackId ? `/track/${trackId}` : '#';
    }
    if (activeTab === 'albums') {
      return item.id ? `/album/${item.id}` : '#';
    }
    if (activeTab === 'artists') {
      return item.id ? `/artist/${item.id}` : '#';
    }
    if (activeTab === 'playlists') {
      return item.id ? `/playlist/${item.id}` : '#';
    }
    return '#';
  }, [activeTab]);

  const openItem = useCallback((item) => {
    const href = getItemHref(item);
    if (href && href !== '#' && !isPending) {
      const targetNavId = item.id || item.trackId || item.targetId;
      setNavigatingId(targetNavId);
      startTransition(() => {
        router.push(href);
      });
    }
  }, [getItemHref, isPending, router]);

  const deleteItem = useCallback((item) => {
    if (!item) return;
    if (activeTab === 'songs') {
      handleClearItem('songs', item.trackId || item.trackURI || item.id, setSongs);
    } else if (activeTab === 'albums') {
      handleClearItem('albums', item.id, setAlbums);
    } else if (activeTab === 'artists') {
      handleClearItem('artists', item.id, setArtists);
    } else if (activeTab === 'playlists') {
      if (item.isCustom) {
        handleDeleteCustomPlaylist(item.id);
      } else {
        handleClearItem('playlists', item.id, setPlaylists);
      }

    }
  }, [activeTab]);

  const getActionLabel = useCallback(() => {
    if (activeTab === 'songs') return 'View Track';
    if (activeTab === 'albums') return 'View Album';
    if (activeTab === 'artists') return 'View Artist';
    if (activeTab === 'playlists') return 'Open Playlist';
    return 'View';
  }, [activeTab]);

  return (
    <div className="min-h-screen bg-[var(--theme-bg)] text-[var(--theme-fg)] mx-auto max-w-6xl p-4 sm:p-6 lg:px-8 pb-28 pt-8 sm:pt-12 transition-colors duration-300">
      <header className="flex items-center justify-between gap-3 mb-6 flex-wrap">
        <h1 className="text-4xl sm:text-5xl font-bold tracking-tight">Library</h1>
        <div className="flex gap-4 text-sm font-semibold text-[var(--theme-accent)]">
          <Link href="/account">My profile</Link>
          <Link href="/journal">Music Journal <ArrowUpRight className="inline" size={15}/></Link>
        </div>
      </header>
      <nav aria-label="Saved collections" className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        {tabs.map(({ id, label, count, icon: Icon }) => {
          const list = { songs, albums, artists, playlists: allPlaylists }[id];
          const images = list.flatMap(item => [art(item), ...(item.tracks?.items || []).slice(0,3).map(row => art(row.track || row))]).filter(Boolean).slice(0,3);
          return (
            <Link key={id} href={`/library?tab=${id}`} scroll={false} aria-current={activeTab === id ? "page" : undefined}
              className="relative p-4 rounded-3xl bg-[var(--theme-surface)] aria-[current=page]:ring-2 ring-[var(--theme-accent)] transition hover:bg-[var(--theme-card)]">
              <div className="flex -space-x-4 items-center h-12 mb-3" aria-hidden="true">
                {images.length ? images.map((src, i) => <div key={i} className="size-12 shadow-lg" style={{transform: `rotate(${(i - 1) * 7}deg)`}}>
                  <LibraryCoverImage src={src} alt="" isCircle={id === 'artists'} />
                </div>) : <Icon size={28} className="text-[var(--theme-accent)]"/>}
              </div>
              <div className="flex items-center justify-between gap-2 font-bold">{label}<span className="text-sm text-[var(--theme-muted)]">{count}</span></div>
            </Link>
          );
        })}
      </nav>

      {/* View Options Switcher: Slider (Touch Deck of Cards) | Grid Box | List */}
          <div className="flex items-center justify-between gap-3 mb-8 flex-wrap">
            {/* If playlists tab, display Create and Import buttons */}
            {activeTab === 'playlists' ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setIsImportModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[var(--theme-surface)] hover:bg-[var(--theme-card)] text-[var(--theme-fg)] border border-[var(--theme-border)] font-bold text-xs rounded-full transition active:scale-95 shadow-sm cursor-pointer"
                  title="Import from Spotify"
                >
                  <UploadCloud size={14} className="text-[var(--theme-accent)]" />
                  <span>Import Playlist</span>
                </button>
                <button
                  onClick={() => setIsCreateModalOpen(true)}
                  className="flex items-center gap-1.5 px-3.5 py-1.5 bg-[var(--theme-accent)] text-[var(--theme-accent-fg)] font-bold text-xs rounded-full hover:opacity-90 transition active:scale-95 shadow-sm cursor-pointer"
                >
                  <Plus size={14} />
                  <span>Create Playlist</span>
                </button>
              </div>
            ) : (
              <div className="text-xs text-[var(--theme-muted)] font-medium">
                {currentList.length} {currentList.length === 1 ? 'item' : 'items'} saved
              </div>
            )}

            {/* View Mode Toggle Pill (Slider, Grid, List) */}
            {currentList.length > 0 && (
              <div className="inline-flex items-center p-1 rounded-full bg-[var(--theme-surface)] border border-[var(--theme-border)] shadow-inner">
                <button
                  onClick={() => handleChangeViewMode('slider')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    viewMode === 'slider'
                      ? 'bg-[var(--theme-accent)] text-[var(--theme-accent-fg)] shadow-sm'
                      : 'text-[var(--theme-muted)] hover:text-[var(--theme-fg)]'
                  }`}
                  title="Card Deck Swiper"
                >
                  <Layers size={13} />
                  <span className="hidden sm:inline">Deck</span>
                </button>
                <button
                  onClick={() => handleChangeViewMode('grid')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-[var(--theme-accent)] text-[var(--theme-accent-fg)] shadow-sm'
                      : 'text-[var(--theme-muted)] hover:text-[var(--theme-fg)]'
                  }`}
                  title="Grid Gallery"
                >
                  <LayoutGrid size={13} />
                  <span className="hidden sm:inline">Grid</span>
                </button>
                <button
                  onClick={() => handleChangeViewMode('list')}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-[var(--theme-accent)] text-[var(--theme-accent-fg)] shadow-sm'
                      : 'text-[var(--theme-muted)] hover:text-[var(--theme-fg)]'
                  }`}
                  title="Compact List"
                >
                  <List size={13} />
                  <span className="hidden sm:inline">List</span>
                </button>
              </div>
            )}
          </div>

          {currentList.length === 0 ? (
            <EmptyState type={activeTab} />
          ) : (
            <>
              {/* VIEW MODE 1: INTERACTIVE 3D SWIPEABLE CARDS */}
              {viewMode === 'slider' && (
                <div className="w-full flex flex-col items-center justify-center my-4 animate-fade-in">
                  <LibraryTouchSlider
                    items={currentList}
                    currentIndex={sliderIndex}
                    activeIndex={sliderIndex}
                    onIndexChange={setSliderIndex}
                    onChangeIndex={setSliderIndex}
                    activeTab={activeTab}
                    getItemImage={getItemImage}
                    getItemTitle={getItemTitle}
                    getItemSubtitle={getItemSubtitle}
                    getItemMeta={(item) => item?.releaseDate || item?.release_date || item?.year || ''}
                    onOpenItem={openItem}
                    onDeleteItem={deleteItem}
                    getActionLabel={getActionLabel}
                    actionLabel={getActionLabel()}
                  />
                </div>
              )}

              {/* VIEW MODE 2: RESPONSIVE GRID BOXES */}
              {viewMode === 'grid' && (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 sm:gap-6 animate-fade-in">
                  {currentList.map((item, idx) => {
                    const isItemNavigating = isPending && (navigatingId === item.id || navigatingId === item.trackId);
                    return (
                      <div
                        key={item.id || item.trackId || idx}
                        onClick={() => openItem(item)}
                        className={`group relative flex flex-col bg-[var(--theme-card)]/80 hover:bg-[var(--theme-card)] border border-[var(--theme-border)] hover:border-[var(--theme-accent)]/50 rounded-2xl sm:rounded-3xl p-3 transition-all duration-300 shadow-md hover:shadow-xl ${
                          isItemNavigating ? 'opacity-75 pointer-events-none cursor-wait' : 'cursor-pointer'
                        }`}
                      >
                        <div className={`aspect-square w-full relative mb-3 overflow-hidden shadow-sm ${activeTab === 'artists' ? 'rounded-full' : 'rounded-xl'}`}>
                          {activeTab === 'playlists' ? (
                            <PlaylistCover
                              images={item.images}
                              isCustom={item.isCustom}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                            />
                          ) : (
                            <LibraryCoverImage
                              src={getItemImage(item, 'medium')}
                              alt={getItemTitle(item)}
                              isCircle={activeTab === 'artists'}
                              priority={idx < 6}
                              className="w-full h-full group-hover:scale-105 transition-transform duration-500"
                            />
                          )}

                          {isItemNavigating && (
                            <div className="absolute inset-0 bg-black/60 backdrop-blur-[1px] flex flex-col items-center justify-center gap-1.5 animate-fade-in z-20">
                              <DiscLoader size={24} />
                              <span className="text-[9px] font-bold text-white tracking-widest uppercase">Routing...</span>
                            </div>
                          )}

                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteItem(item);
                            }}
                            className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/60 hover:bg-red-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shadow-md z-10"
                            title="Remove from Library"
                            aria-label="Remove item"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>

                        <div className="min-w-0 flex-1 flex flex-col justify-between">
                          <div>
                            <h4 className="text-sm font-bold text-[var(--theme-fg)] group-hover:text-[var(--theme-accent)] transition truncate">
                              {getItemTitle(item)}
                            </h4>
                            <p className="text-xs text-[var(--theme-muted)] truncate mt-0.5">
                              {getItemSubtitle(item)}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* VIEW MODE 3: COMPACT LIST */}
              {viewMode === 'list' && (
                <div className="flex flex-col gap-2 animate-fade-in max-w-3xl mx-auto w-full">
                  {currentList.map((item, idx) => {
                    const isItemNavigating = isPending && (navigatingId === item.id || navigatingId === item.trackId);
                    return (
                      <div
                        key={item.id || item.trackId || idx}
                        onClick={() => openItem(item)}
                        className={`flex items-center justify-between p-3 rounded-2xl bg-[var(--theme-card)]/70 hover:bg-[var(--theme-card)] border border-[var(--theme-border)] hover:border-[var(--theme-accent)]/50 transition-all shadow-xs group ${
                          isItemNavigating ? 'opacity-75 pointer-events-none cursor-wait' : 'cursor-pointer'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1 pr-3">
                          <div className={`w-12 h-12 relative overflow-hidden shrink-0 shadow-xs ${activeTab === 'artists' ? 'rounded-full' : 'rounded-xl'}`}>
                            {activeTab === 'playlists' ? (
                              <PlaylistCover
                                images={item.images}
                                isCustom={item.isCustom}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <LibraryCoverImage
                                src={getItemImage(item, 'small')}
                                alt={getItemTitle(item)}
                                isCircle={activeTab === 'artists'}
                                priority={idx < 8}
                                className="w-full h-full"
                              />
                            )}
                            {isItemNavigating && (
                              <div className="absolute inset-0 bg-black/60 backdrop-blur-[1px] flex items-center justify-center animate-fade-in z-20">
                                <DiscLoader size={20} />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <h4 className="text-sm font-bold text-[var(--theme-fg)] group-hover:text-[var(--theme-accent)] transition truncate">
                              {getItemTitle(item)}
                            </h4>
                            <p className="text-xs text-[var(--theme-muted)] truncate">
                              {getItemSubtitle(item)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => openItem(item)}
                            disabled={isPending}
                            className="px-3 py-1.5 bg-[var(--theme-accent)] text-[var(--theme-accent-fg)] font-bold text-xs rounded-full hover:opacity-90 transition cursor-pointer flex items-center gap-1.5 shadow-sm active:scale-95 disabled:opacity-75 disabled:cursor-wait"
                          >
                            {isItemNavigating ? (
                              <>
                                <DiscLoader size={12} />
                                <span>Routing...</span>
                              </>
                            ) : (
                              <>
                                <span>Open</span>
                                <ArrowRight size={12} />
                              </>
                            )}
                          </button>
                          <button
                            onClick={() => deleteItem(item)}
                            className="p-2 text-red-400 hover:text-red-300 hover:bg-red-500/10 rounded-xl transition cursor-pointer active:scale-95"
                            title="Remove from Library"
                            aria-label="Remove item"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}

      {/* Create Playlist Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm px-4">
          <div className="absolute inset-0" onClick={() => setIsCreateModalOpen(false)} />
          <div className="relative max-w-sm w-full bg-[var(--theme-card)] border border-[var(--theme-border)] rounded-3xl shadow-2xl p-6 z-10 text-[var(--theme-fg)]">
            <h3 className="text-lg font-bold text-[var(--theme-fg)] mb-4">Create Custom Playlist</h3>
            <form onSubmit={(e) => {
              e.preventDefault();
              if (!newPlName.trim()) return;
              try {
                const savedPls = JSON.parse(localStorage.getItem('customPlaylists') || '[]');
                const newPl = {
                  id: `custom-${Date.now()}`,
                  name: newPlName.trim(),
                  title: newPlName.trim(),
                  description: newPlDesc.trim() || 'Custom playlist created on GrooveEstrella.',
                  image: FALLBACK_COVER_SVG,
                  images: [{ url: FALLBACK_COVER_SVG }],
                  owner: { display_name: localStorage.getItem('userName') || 'You' },
                  tracks: { total: 0, items: [] }
                };
                savedPls.push(newPl);
                localStorage.setItem('customPlaylists', JSON.stringify(savedPls));
                setCustomPlaylists(savedPls);
                setIsCreateModalOpen(false);
                setNewPlName('');
                setNewPlDesc('');
                toast.success(`Created playlist "${newPl.name}"! 🎉`);
              } catch (_) {}
            }} className="flex flex-col gap-4">
              <div>
                <label className="block text-xs font-bold text-[var(--theme-muted)] uppercase tracking-wider mb-2">Playlist Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Chill Beats"
                  value={newPlName}
                  onChange={(e) => setNewPlName(e.target.value)}
                  className="w-full bg-[var(--theme-surface)] border border-[var(--theme-border)] rounded-2xl py-3 px-4 text-[var(--theme-fg)] placeholder:text-[var(--theme-muted)]/50 text-sm focus:outline-none focus:border-[var(--theme-accent)] focus:ring-1 focus:ring-[var(--theme-accent)] transition"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[var(--theme-muted)] uppercase tracking-wider mb-2">Description (Optional)</label>
                <textarea
                  placeholder="Tell us about this playlist..."
                  value={newPlDesc}
                  onChange={(e) => setNewPlDesc(e.target.value)}
                  rows={3}
                  className="w-full bg-[var(--theme-surface)] border border-[var(--theme-border)] rounded-2xl py-3 px-4 text-[var(--theme-fg)] placeholder:text-[var(--theme-muted)]/50 text-sm focus:outline-none focus:border-[var(--theme-accent)] focus:ring-1 focus:ring-[var(--theme-accent)] transition resize-none"
                />
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="flex-1 py-2.5 border border-[var(--theme-border)] text-[var(--theme-fg)] font-bold rounded-full hover:bg-[var(--theme-surface)] transition text-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-[var(--theme-accent)] hover:opacity-90 text-[var(--theme-accent-fg)] font-bold rounded-full transition text-sm cursor-pointer"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Import Playlist Modal */}
      <ImportPlaylistModal
        isOpen={isImportModalOpen}
        onClose={() => setIsImportModalOpen(false)}
        onPlaylistImported={(imported) => {
          setCustomPlaylists((prev) => [imported, ...prev]);
        }}
      />
    </div>
  );
}

function EmptyState({ type }) {
  return (
    <div className="text-center py-20 bg-[var(--theme-card)]/80 border border-[var(--theme-border)] rounded-3xl p-8 max-w-md mx-auto">
      <FolderHeart className="w-12 h-12 text-[var(--theme-muted)] mx-auto mb-4" />
      <h3 className="text-lg font-bold text-[var(--theme-fg)] mb-2">No Saved {type.charAt(0).toUpperCase() + type.slice(1)}</h3>
      <p className="text-sm text-[var(--theme-muted)] mb-6 leading-relaxed">
        Items you bookmark while discovering new music will be collected here.
      </p>
      <Link href="/" className="inline-flex items-center px-6 py-2.5 bg-[var(--theme-accent)] text-[var(--theme-accent-fg)] font-bold text-sm rounded-full hover:scale-105 active:scale-95 transition-all shadow-md">
        Start Exploring
      </Link>
    </div>
  );
}

export default function LibraryPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[var(--theme-bg)] text-[var(--theme-muted)] flex items-center justify-center text-sm font-medium">
          Loading your library...
        </div>
      }
    >
      <LibraryContent />
    </Suspense>
  );
}
