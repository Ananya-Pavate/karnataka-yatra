// ==============================================================================
// Blog / Travel Stories Page
// ==============================================================================
import { useState, useEffect } from 'react';
import { Clock, BookOpen } from 'lucide-react';
import api from '../../api/client';
import ImageWithFallback from '../../components/common/ImageWithFallback';

export default function StoriesPage() {
  const [blogs, setBlogs] = useState([]);
  const [activeBlog, setActiveBlog] = useState(null);

  useEffect(() => {
    api
      .get('/content/blogs')
      .then((res) => setBlogs(res.data.blogs || []))
      .catch(() => setBlogs([]));
  }, []);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
      <div className="mb-8">
        <p className="text-xs font-bold uppercase tracking-wider text-ghats-700">Journal & Field Notes</p>
        <h1 className="font-serif text-3xl sm:text-4xl font-bold text-hampi-900">
          Karnataka Travel Stories
        </h1>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        {blogs.map((blog) => (
          <article
            key={blog._id}
            onClick={() => setActiveBlog(blog)}
            className="cursor-pointer overflow-hidden rounded-3xl border border-hampi-200 bg-white shadow-sm hover:shadow-lg transition flex flex-col"
          >
            <div className="h-56 overflow-hidden">
              <ImageWithFallback
                src={blog.coverImage}
                title={blog.title}
                subtitle={blog.region}
                region={blog.region}
                alt={blog.title}
                className="h-full w-full object-cover hover:scale-105 transition duration-500"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col">
              <div className="flex items-center justify-between text-xs text-ghats-700 font-semibold">
                <span>{blog.region}</span>
                <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5" /> {blog.readTimeMinutes} min read</span>
              </div>
              <h2 className="mt-2 font-serif text-2xl font-bold text-hampi-900">{blog.title}</h2>
              <p className="mt-2 text-sm text-hampi-700">{blog.excerpt}</p>
              <div className="mt-auto pt-4 flex items-center justify-between text-xs text-hampi-500">
                <span>By {blog.authorName}</span>
                <span className="flex items-center gap-1 font-bold text-hampi-900">
                  <BookOpen className="h-3.5 w-3.5" /> Read Story →
                </span>
              </div>
            </div>
          </article>
        ))}
      </div>

      {activeBlog && (
        <div
          onClick={() => setActiveBlog(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-h-[85vh] max-w-2xl overflow-y-auto rounded-3xl bg-white p-6 sm:p-8 shadow-2xl"
          >
            <span className="rounded-full bg-hampi-100 px-3 py-0.5 text-xs font-bold text-hampi-900">
              {activeBlog.region}
            </span>
            <h2 className="mt-3 font-serif text-2xl sm:text-3xl font-bold text-hampi-900">{activeBlog.title}</h2>
            <p className="mt-1 text-xs text-hampi-500">By {activeBlog.authorName} • {activeBlog.readTimeMinutes} min read</p>
            <ImageWithFallback
              src={activeBlog.coverImage}
              title={activeBlog.title}
              subtitle={activeBlog.region}
              region={activeBlog.region}
              alt={activeBlog.title}
              className="mt-4 h-56 w-full rounded-2xl object-cover"
            />
            <p className="mt-5 text-sm sm:text-base leading-relaxed text-hampi-700">{activeBlog.content}</p>
            <button
              type="button"
              onClick={() => setActiveBlog(null)}
              className="mt-6 rounded-xl bg-hampi-900 px-5 py-2 text-xs font-bold text-mysore-400"
            >
              Close Story
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
