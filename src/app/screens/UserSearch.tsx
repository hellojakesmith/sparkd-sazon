import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import { userService, type PublicUser } from '../services/userService';

const AVATAR_COLOURS = ['#2F5D50', '#B06A4E', '#7A8F6A', '#6B4F3A', '#8A9A5B'];
function avatarColour(name: string) {
  return AVATAR_COLOURS[(name.charCodeAt(0) || 0) % AVATAR_COLOURS.length];
}

export function UserSearch() {
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<PublicUser[]>([]);
  const [busyUser, setBusyUser] = useState<string | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      return;
    }

    const id = setTimeout(() => {
      setLoading(true);
      userService.searchUsers(q)
        .then(setResults)
        .finally(() => setLoading(false));
    }, 250);

    return () => clearTimeout(id);
  }, [query]);

  const toggleFollow = async (u: PublicUser) => {
    setBusyUser(u.username);
    try {
      if (u.isFollowing) {
        await userService.unfollowUser(u.username);
      } else {
        await userService.followUser(u.username);
      }
      setResults((prev) => prev.map((r) => (
        r.username === u.username
          ? { ...r, isFollowing: !r.isFollowing, followerCount: (r.followerCount || 0) + (r.isFollowing ? -1 : 1) }
          : r
      )));
    } finally {
      setBusyUser(null);
    }
  };

  return (
    <div className="min-h-screen bg-white pb-24">
      <div className="max-w-sm md:max-w-[640px] mx-auto px-4 pt-10">
        <div className="flex items-center gap-2 mb-4">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="w-9 h-9 rounded-full flex items-center justify-center text-gray-700 hover:bg-gray-100"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-[20px] font-bold text-[#1A1A1A]">Find friends</h1>
        </div>

        <div className="relative mb-4">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by username"
            className="w-full h-11 pl-10 pr-3 rounded-xl border border-[#E8E2DB] bg-[#FCFAF8] text-sm outline-none"
          />
        </div>

        {loading && <p className="text-sm text-gray-500">Searching...</p>}

        {!loading && query.trim() && results.length === 0 && (
          <p className="text-sm text-gray-500">No users found.</p>
        )}

        <div className="space-y-2">
          {results.map((u) => (
            <div key={u._id} className="flex items-center gap-3 p-2 rounded-xl border border-[#EDE6DF]">
              <Link to={`/profile/${u.username}`} className="flex items-center gap-3 flex-1 min-w-0">
                {u.profilePhotoUrl ? (
                  <img src={u.profilePhotoUrl} alt={u.username} className="w-10 h-10 rounded-full object-cover" />
                ) : (
                  <div className="w-10 h-10 rounded-full flex items-center justify-center text-white font-semibold" style={{ backgroundColor: avatarColour(u.username) }}>
                    {u.username[0]?.toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#1A1A1A] truncate">@{u.username}</p>
                  <p className="text-xs text-gray-400">{u.followerCount || 0} followers</p>
                </div>
              </Link>
              <button
                type="button"
                disabled={busyUser === u.username}
                onClick={() => toggleFollow(u)}
                className={`h-8 px-3 rounded-full text-xs font-semibold ${u.isFollowing ? 'bg-[#EFEDE9] text-[#4D4D4D]' : 'bg-[#2F5D50] text-white'}`}
              >
                {busyUser === u.username ? '...' : (u.isFollowing ? 'Following' : 'Follow')}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
