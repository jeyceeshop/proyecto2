const root = document.documentElement;
const url = root.dataset.supabaseUrl;
const key = root.dataset.supabaseKey;
const bucket = 'itse-portfolio';
const publicBucket = 'itse-portfolio-public';
export const allowedFiles = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
export const supabaseEnabled = Boolean(url && key);
export const maxSupabaseFile = 50_000_000;
let connection;

function client() {
  if (!connection) {
    connection = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = '/static/vendor/supabase-2.89.0.js';
      script.onload = () => {
        try {
          resolve(window.supabase.createClient(url, key, { auth: { detectSessionInUrl: false } }));
        } catch (error) {
          reject(error);
        }
      };
      script.onerror = () => reject(new Error('503'));
      document.head.append(script);
    });
  }
  return connection;
}

async function identity(db, user) {
  if (!user) return { user: null };
  const { data: profile, error } = await db.from('portfolio_profiles')
    .select('id,display_name,role').eq('id', user.id).maybeSingle();
  if (error) throw new Error('503');
  if (!profile) throw new Error('403');
  return { user: { id: profile.id, username: profile.display_name, role: profile.role } };
}

async function feed(db, mine, review = false) {
  const entries = await rpc(db, 'portfolio_feed', { mine, review });
  if (mine || review) return entries;
  const paths = entries.flatMap(entry => entry.files.map(file => file.path));
  const signed = new Map();
  for (let i = 0; i < paths.length; i += 50) {
    const { data, error: fileError } = await db.storage.from(publicBucket).createSignedUrls(paths.slice(i, i + 50), 300);
    if (fileError) throw new Error('503');
    data.forEach(file => { if (file.signedUrl) signed.set(file.path, file.signedUrl); });
  }
  return entries.map(entry => ({
    ...entry,
    files: entry.files.map(file => {
      const link = signed.get(file.path);
      const url = link && file.mime === 'application/octet-stream' ? link + '&download=' + encodeURIComponent(file.filename) : link;
      return {...file, url: url || null};
    }),
  }));
}

async function submit(db, form) {
  const { data: { user } } = await db.auth.getUser();
  if (!user) throw new Error('403');
  const files = form.getAll('files');
  if (files.length < 1 || files.length > 10 || files.some(file => !file.size || !allowedFiles.includes(file.type))) throw new Error('400');
  if (files.some(file => file.size > maxSupabaseFile) ||
      files.reduce((sum, file) => sum + file.size, 0) > 100_000_000) throw new Error('413');

  const entry = crypto.randomUUID();
  const store = db.storage.from(bucket);
  const originals = [];
  try {
    for (const [index, file] of files.entries()) {
      const path = `${user.id}/${entry}/${index + 1}`;
      originals.push({path, ordinal: index + 1});
      const { error } = await store.upload(path, file, { upsert: false, cacheControl: '0' });
      if (error) throw new Error(Number(error.statusCode) === 413 ? '413' : '503');
    }
    await withPublicCopies(db, {id: entry, files: originals}, async copyRevision => {
      try {
        await rpc(db, 'portfolio_submit_direct', {
          entry,
          unit_id: Number(form.get('unit_id')),
          title: form.get('title'),
          description: form.get('description'),
          learning: form.get('learning'),
          filenames: files.map(file => file.name.slice(0, 200)),
          copy_revision: copyRevision,
        });
      } catch (error) {
        // Confirm whether an interrupted response still committed the submission.
        if (error.message !== '503') throw error;
        const mine = await feed(db, true);
        if (!mine.some(record => record.id === entry && record.status === 'approved')) throw error;
      }
    });
    return { id: entry, status: 'approved' };
  } catch (error) {
    await removeFiles(db, bucket, originals.map(file => file.path)).catch(() => {});
    throw error;
  }
}

async function rpc(db, name, body) {
  const { data, error } = await db.rpc(name, body);
  if (error) throw new Error(({ '22023': '400', '42501': '403', '40001': '409' })[error.code] || '503');
  return data;
}

async function removeFiles(db, target, paths) {
  if (!paths.length) return;
  const { error } = await db.storage.from(target).remove(paths);
  if (error) return { cleanupPending: true };
}

async function withPublicCopies(db, item, action) {
  const copyRevision = crypto.randomUUID();
  const copied = [];
  try {
    for (const file of item.files) {
      const target = `${item.id}/${copyRevision}/${file.ordinal}`;
      copied.push(target);
      const { error } = await db.storage.from(bucket).copy(file.path, target, { destinationBucket: publicBucket });
      if (error) throw new Error('503');
    }
    return await action(copyRevision);
  } catch (error) {
    // Public copies already referenced by a committed publication cannot be deleted here.
    await removeFiles(db, publicBucket, copied).catch(() => {});
    throw error;
  }
}

async function reviewSubmission(db, { item, decision, reason }) {
  const review = copyRevision => rpc(db, 'portfolio_review', {
    entry: item.id, decision, review_reason: reason || null,
    copy_revision: copyRevision, expected_revision: item.revision,
  });
  const remove = decision === 'approve' ? await withPublicCopies(db, item, review) : await review(null);
  return removeFiles(db, publicBucket, remove);
}
export async function supabaseApi(path, options) {
  const db = await client();
  switch (path) {
    case 'session': {
      const { data: { session } } = await db.auth.getSession();
      if (!session) return { user: null };
      return identity(db, session.user);
    }
    case 'login': {
      const { username, password } = JSON.parse(options.body);
      const { data, error } = await db.auth.signInWithPassword({ email: username, password });
      if (error) throw new Error(error.status && error.status < 500 ? '401' : '503');
      try {
        return await identity(db, data.user);
      } catch (error) {
        await db.auth.signOut({scope: 'local'});
        throw error;
      }
    }
    case 'logout': {
      const { error } = await db.auth.signOut({scope: 'local'});
      if (error) throw new Error('503');
      return { user: null };
    }
    case 'catalog': {
      const { data, error } = await db.from('portfolio_units').select('id,subject,unit').eq('selectable', true).order('id');
      if (error) throw new Error('503');
      return data;
    }
    case 'portfolio':
      return feed(db, false);
    case 'submissions':
      return options.method === 'POST' ? submit(db, options.body) : feed(db, true);
    case 'review-list':
      return feed(db, false, true);
    case 'review':
      return reviewSubmission(db, options.body);
    case 'publish-owned': {
      const item = options.body;
      return withPublicCopies(db, item, copyRevision => rpc(db, 'portfolio_publish_owned', {
        entry: item.id, expected_revision: item.revision, copy_revision: copyRevision,
      }));
    }
    case 'edit':
      return rpc(db, 'portfolio_edit', options.body);
    case 'delete': {
      const paths = await rpc(db, 'portfolio_delete_owned', options.body);
      // Storage checks that the original still exists when authorizing removal of its public copy.
      const cleanup = () => ({cleanupPending: true});
      const copies = await removeFiles(db, publicBucket, paths.copies).catch(cleanup);
      return copies || removeFiles(db, bucket, paths.originals).catch(cleanup);
    }
    case 'attachment': {
      const { data, error } = await db.storage.from(bucket).download(options.body.path);
      if (error) throw new Error('403');
      return data;
    }
    default:
      throw new Error('404');
  }
}
