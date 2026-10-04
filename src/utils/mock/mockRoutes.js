// MOCK ROUTES: fake versions of the backend endpoints.
// Delete the whole utils/mock/ folder when every endpoint is real.
//
// When the backend finishes an endpoint, delete its entry from `routes` below.
// apiCall then finds no mock for that URL and calls the real API instead.

import { db, rememberLogin } from './mockData'
import { formatDate, formatTime } from '../format'

const MOCK_DELAY_MS = import.meta.env.MODE === 'test' ? 0 : 300

// Each route: method, path (":name" matches one URL segment) and a handler.
// A handler receives { params, data, query } and returns the response body,
// or calls fail(status, message, fields) to return an error like the backend would.
const routes = [
  // ---------- Phase 1.B: auth ----------
  {
    method: 'post',
    path: '/auth/register',
    handler: ({ data }) => {
      if (db.users.some((u) => u.email === data.email.toLowerCase())) {
        fail(400, 'Please fix the highlighted fields.', { email: 'An account with this email already exists.' })
      }
      const user = {
        id: db.users.length + 1,
        fullName: data.fullName,
        email: data.email.toLowerCase(),
        password: data.password,
        phone: data.phone,
        role: 'user',
        emailVerified: true, // mock only: no email is sent, so new accounts are confirmed at once
        identityStatus: 'unverified',
        profilePhotoUrl: null,
        lateCancellations: 0,
        createdAt: new Date().toISOString(),
      }
      db.users.push(user)
      // Registering also logs you in. (A new account is lost on refresh, like all mock changes,
      // so after a refresh you are logged out again.)
      db.currentUserId = user.id
      rememberLogin(user.id)
      return { user: publicUser(user) }
    },
  },
  {
    method: 'post',
    path: '/auth/login',
    handler: ({ data }) => {
      const user = db.users.find((u) => u.email === data.email.toLowerCase() && u.password === data.password)
      if (!user) fail(401, 'Wrong email or password.')
      db.currentUserId = user.id
      rememberLogin(user.id)
      return { user: publicUser(user) }
    },
  },
  {
    method: 'post',
    path: '/auth/logout',
    handler: () => {
      db.currentUserId = null
      rememberLogin(null)
      return { ok: true }
    },
  },
  { method: 'get', path: '/auth/me', handler: () => ({ user: publicUser(currentUser()) }) },
  {
    method: 'post',
    path: '/auth/verify-email',
    handler: ({ data }) => {
      if (data.token === 'expired') fail(400, 'This link has expired. Log in and ask for a new one.')
      const user = db.users.find((u) => u.id === db.currentUserId)
      if (user) user.emailVerified = true
      return { ok: true }
    },
  },
  {
    method: 'post',
    path: '/auth/resend-verification',
    handler: () => {
      currentUser()
      return { ok: true }
    },
  },
  { method: 'post', path: '/auth/forgot-password', handler: () => ({ ok: true }) },
  {
    method: 'post',
    path: '/auth/reset-password',
    handler: ({ data }) => {
      if (data.token === 'expired') fail(400, 'This link has expired. Ask for a new one.')
      return { ok: true }
    },
  },

  // ---------- Phase 1.B: profile ----------
  {
    method: 'patch',
    path: '/users/me',
    handler: ({ data }) => {
      const user = currentUser()
      user.fullName = data.fullName
      user.phone = data.phone
      return { user: publicUser(user) }
    },
  },
  {
    method: 'post',
    path: '/users/me/photo',
    handler: ({ data }) => {
      const user = currentUser()
      const photo = data.get('photo')
      // A local preview URL stands in for the uploaded file's address.
      user.profilePhotoUrl = URL.createObjectURL ? URL.createObjectURL(photo) : 'photo.jpg'
      return { user: publicUser(user) }
    },
  },
  {
    method: 'patch',
    path: '/users/me/password',
    handler: ({ data }) => {
      const user = currentUser()
      if (data.currentPassword !== user.password) {
        fail(400, 'Please fix the highlighted fields.', { currentPassword: 'This is not your current password.' })
      }
      user.password = data.newPassword
      return { ok: true }
    },
  },

  // ---------- Phase 1.C: owner identity verification ----------
  {
    method: 'get',
    path: '/verification/identity',
    handler: () => {
      const latest = latestSubmission(currentUser().id)
      return { verification: latest ? ownView(latest) : null }
    },
  },
  {
    method: 'post',
    path: '/verification/identity',
    handler: ({ data }) => {
      const user = currentUser()
      if (!user.emailVerified) fail(403, 'Confirm your email first.')
      if (user.identityStatus === 'pending') fail(409, 'Your ID is already being reviewed.')
      if (user.identityStatus === 'verified') fail(409, 'Your ID is already verified.')
      const front = data.get('idFront')
      const back = data.get('idBack')
      if (!front || !back) fail(400, 'Upload both sides of your ID.')

      const submission = {
        id: db.identityVerifications.length + 1,
        userId: user.id,
        status: 'pending',
        rejectionReason: null,
        createdAt: new Date().toISOString(),
        reviewedAt: null,
        // Local preview URLs stand in for the private storage links
        idFrontUrl: URL.createObjectURL ? URL.createObjectURL(front) : 'front.jpg',
        idBackUrl: URL.createObjectURL ? URL.createObjectURL(back) : 'back.jpg',
      }
      db.identityVerifications.push(submission)
      user.identityStatus = 'pending'
      return { verification: ownView(submission) }
    },
  },
  {
    method: 'get',
    path: '/admin/identity',
    handler: ({ query }) => {
      currentAdmin()
      const status = query.status || 'pending'
      const items = db.identityVerifications.filter((v) => v.status === status)
      // Pending: oldest first, so nobody waits forever. Decided ones: newest decision first.
      if (status === 'pending') items.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      else items.sort((a, b) => b.reviewedAt.localeCompare(a.reviewedAt))
      return { items: items.map(adminListView), total: items.length }
    },
  },
  {
    method: 'get',
    path: '/admin/identity/:id',
    handler: ({ params }) => {
      currentAdmin()
      return { verification: adminDetailView(findSubmission(params.id)) }
    },
  },
  {
    method: 'post',
    path: '/admin/identity/:id/approve',
    handler: ({ params }) => {
      currentAdmin()
      const submission = findSubmission(params.id)
      if (submission.status !== 'pending') fail(409, 'This submission was already reviewed.')
      submission.status = 'approved'
      submission.reviewedAt = new Date().toISOString()
      db.users.find((u) => u.id === submission.userId).identityStatus = 'verified'
      return { verification: adminDetailView(submission) }
    },
  },
  {
    method: 'post',
    path: '/admin/identity/:id/reject',
    handler: ({ params, data }) => {
      currentAdmin()
      const submission = findSubmission(params.id)
      if (submission.status !== 'pending') fail(409, 'This submission was already reviewed.')
      if (!data.reason || !data.reason.trim()) fail(400, 'Please fix the highlighted fields.', { reason: 'Write a reason.' })
      submission.status = 'rejected'
      submission.rejectionReason = data.reason.trim()
      submission.reviewedAt = new Date().toISOString()
      db.users.find((u) => u.id === submission.userId).identityStatus = 'rejected'
      return { verification: adminDetailView(submission) }
    },
  },

  // ---------- Phase 1.D: listings ----------
  { method: 'get', path: '/categories', handler: () => ({ items: db.categories }) },
  { method: 'get', path: '/amenities', handler: () => ({ items: db.amenities }) },
  {
    method: 'get',
    path: '/spaces/mine',
    handler: () => {
      const user = currentUser()
      const mine = db.spaces.filter((s) => s.ownerId === user.id && s.status !== 'deleted')
      return { items: mine.map(spaceCard), total: mine.length }
    },
  },
  {
    method: 'post',
    path: '/spaces',
    handler: ({ data }) => {
      const user = currentUser()
      if (!user.emailVerified) fail(403, 'Confirm your email first.')
      if (!data.title || !data.title.trim()) fail(400, 'Please fix the highlighted fields.', { title: 'Give your space a title.' })
      const now = new Date().toISOString()
      const created = {
        id: db.spaces.length + 1,
        ownerId: user.id,
        status: 'draft',
        title: data.title.trim(),
        description: '',
        categoryId: null,
        capacity: null,
        areaM2: null,
        city: 'Sulaimani',
        lat: null,
        lng: null,
        landmark: '',
        addressText: '',
        amenityIds: [],
        extraFeatures: [],
        hourlyPriceIqd: null,
        securityDepositIqd: null,
        paymentTiming: 'start',
        houseRules: '',
        minHours: 1,
        maxHours: 12,
        advanceNoticeHours: 2,
        bufferMinutes: 0,
        photos: [],
        rejectionReason: null,
        ownershipDeclaredAt: null,
        publishedAt: null,
        createdAt: now,
        updatedAt: now,
      }
      db.spaces.push(created)
      return { space: created }
    },
  },
  { method: 'get', path: '/spaces/:id/manage', handler: ({ params }) => ({ space: ownSpace(params.id) }) },
  {
    method: 'patch',
    path: '/spaces/:id',
    handler: ({ params, data }) => {
      const found = ownSpace(params.id)
      if (data.title !== undefined && !data.title.trim()) {
        fail(400, 'Please fix the highlighted fields.', { title: 'Give your space a title.' })
      }
      if ((data.minHours ?? found.minHours) > (data.maxHours ?? found.maxHours)) {
        fail(400, 'Please fix the highlighted fields.', { maxHours: "The longest booking can't be shorter than the shortest." })
      }
      // PLAN.md decision 5: a live space needs a new visit if it moves or holds more people
      const moved = data.lat !== undefined && (data.lat !== found.lat || data.lng !== found.lng)
      const bigger = data.capacity !== undefined && data.capacity > found.capacity
      for (const key of EDITABLE_SPACE_FIELDS) {
        if (data[key] !== undefined) found[key] = data[key]
      }
      if (['published', 'paused'].includes(found.status) && (moved || bigger)) found.status = 'awaiting_visit'
      found.updatedAt = new Date().toISOString()
      return { space: found }
    },
  },
  {
    method: 'post',
    path: '/spaces/:id/photos',
    handler: ({ params, data }) => {
      const found = ownSpace(params.id)
      const files = data.getAll('photos')
      if (found.photos.length + files.length > 10) fail(400, 'A space can have at most 10 photos.')
      for (const file of files) {
        found.photos.push({
          id: db.nextPhotoId++,
          url: URL.createObjectURL ? URL.createObjectURL(file) : file.name,
          position: found.photos.length,
        })
      }
      return { photos: found.photos }
    },
  },
  {
    method: 'delete',
    path: '/spaces/:id/photos/:photoId',
    handler: ({ params }) => {
      const found = ownSpace(params.id)
      found.photos = found.photos
        .filter((p) => p.id !== Number(params.photoId))
        .map((p, index) => ({ ...p, position: index }))
      return { photos: found.photos }
    },
  },
  {
    method: 'put',
    path: '/spaces/:id/photos/order',
    handler: ({ params, data }) => {
      const found = ownSpace(params.id)
      found.photos = data.photoIds.map((photoId, index) => ({
        ...found.photos.find((p) => p.id === photoId),
        position: index,
      }))
      return { photos: found.photos }
    },
  },
  {
    method: 'post',
    path: '/spaces/:id/submit',
    handler: ({ params, data }) => {
      const found = ownSpace(params.id)
      const user = currentUser()
      if (user.identityStatus !== 'verified') fail(403, 'Your ID must be approved before you can submit a space.')
      if (!['draft', 'rejected'].includes(found.status)) fail(409, 'This space has already been submitted.')
      const missing = missingForSubmit(found, data.ownershipDeclared)
      if (Object.keys(missing).length > 0) fail(400, 'Fill in the highlighted fields to submit.', missing)
      found.status = 'awaiting_visit'
      found.rejectionReason = null
      found.ownershipDeclaredAt = new Date().toISOString()
      return { space: found }
    },
  },
  {
    method: 'post',
    path: '/spaces/:id/pause',
    handler: ({ params }) => {
      const found = ownSpace(params.id)
      if (found.status !== 'published') fail(409, 'Only a live space can be paused.')
      found.status = 'paused'
      return { space: found }
    },
  },
  {
    method: 'post',
    path: '/spaces/:id/unpause',
    handler: ({ params }) => {
      const found = ownSpace(params.id)
      if (found.status !== 'paused') fail(409, 'This space is not paused.')
      found.status = 'published'
      return { space: found }
    },
  },
  // ---------- Phase 1.E: availability ----------
  {
    method: 'get',
    path: '/spaces/:id/availability-rules',
    handler: ({ params }) => {
      const found = ownSpace(params.id)
      const rules = db.availabilityRules.filter((r) => r.spaceId === found.id)
      return { rules: rules.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })) }
    },
  },
  {
    method: 'put',
    path: '/spaces/:id/availability-rules',
    handler: ({ params, data }) => {
      const found = ownSpace(params.id)
      // Same checks as the backend: 30-minute steps, at least 1 hour long, no overlap on the same day.
      for (const rule of data.rules) {
        if (minutesOf(rule.startTime) % 30 || minutesOf(rule.endTime) % 30) fail(400, 'Times must be on :00 or :30.')
        if (minutesOf(rule.endTime) - minutesOf(rule.startTime) < 60) fail(400, 'Each range must be at least 1 hour long.')
        const sameDay = data.rules.filter((r) => r !== rule && r.dayOfWeek === rule.dayOfWeek)
        if (sameDay.some((r) => rangesOverlap(r, rule))) {
          fail(400, 'Two ranges on the same day overlap.')
        }
      }
      db.availabilityRules = [
        ...db.availabilityRules.filter((r) => r.spaceId !== found.id),
        ...data.rules.map((r) => ({ spaceId: found.id, ...r })),
      ]
      return { rules: data.rules }
    },
  },
  {
    method: 'get',
    path: '/spaces/:id/exceptions',
    handler: ({ params }) => {
      const found = ownSpace(params.id)
      const items = db.availabilityExceptions
        .filter((e) => e.spaceId === found.id)
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      return { items }
    },
  },
  {
    method: 'post',
    path: '/spaces/:id/exceptions',
    handler: ({ params, data }) => {
      const found = ownSpace(params.id)
      if (!['blocked', 'extra'].includes(data.kind)) fail(400, 'Choose Blocked or Extra hours.')
      if (data.endsAt <= data.startsAt) fail(400, 'The end must be after the start.')
      const mine = db.availabilityExceptions.filter((e) => e.spaceId === found.id)
      if (mine.some((e) => e.startsAt < data.endsAt && data.startsAt < e.endsAt)) {
        fail(409, 'This overlaps a blocked period or extra hours you already added.')
      }
      if (data.kind === 'extra') {
        // Extra hours must be outside the normal weekly hours of that day (Sulaimani time = UTC+3).
        const start = new Date(new Date(data.startsAt).getTime() + 3 * 60 * 60 * 1000)
        const startMinutes = start.getUTCHours() * 60 + start.getUTCMinutes()
        const extra = { startMinutes, endMinutes: startMinutes + (new Date(data.endsAt) - new Date(data.startsAt)) / 60000 }
        const normal = db.availabilityRules.filter((r) => r.spaceId === found.id && r.dayOfWeek === start.getUTCDay())
        if (normal.some((r) => minutesOf(r.startTime) < extra.endMinutes && extra.startMinutes < minutesOf(r.endTime))) {
          fail(400, 'Extra hours must be outside the normal opening hours of that day.')
        }
      }
      const exception = { id: db.nextExceptionId++, spaceId: found.id, ...data }
      db.availabilityExceptions.push(exception)
      return { exception }
    },
  },
  {
    method: 'delete',
    path: '/spaces/:id/exceptions/:exceptionId',
    handler: ({ params }) => {
      const found = ownSpace(params.id)
      db.availabilityExceptions = db.availabilityExceptions.filter(
        (e) => !(e.spaceId === found.id && e.id === Number(params.exceptionId)),
      )
      return { ok: true }
    },
  },

  // ---------- Phase 1.F: verification visits (owner side) ----------
  {
    method: 'get',
    path: '/spaces/:id/visit',
    handler: ({ params }) => {
      const visit = activeVisit(ownSpace(params.id).id)
      return { visit: visit ? visitView(visit) : null }
    },
  },
  {
    method: 'post',
    path: '/spaces/:id/visit',
    handler: ({ params, data }) => {
      const found = ownSpace(params.id)
      if (currentUser().identityStatus !== 'verified') fail(403, 'Your ID must be approved before you can book a visit.')
      if (found.status !== 'awaiting_visit') fail(409, "This space doesn't need a visit right now.")
      const startsAt = new Date(data.startsAt).toISOString()
      if (startsAt <= new Date().toISOString()) fail(400, 'This time has passed. Choose another one.')
      if (timeTaken(startsAt)) fail(409, 'Someone just booked this time. Choose another one.')
      // The time must be one of the office-hour times in the next week; the type comes from there.
      const slot = officeHourSlots().find((s) => s.startsAt === startsAt)
      if (!slot) fail(400, 'This time is not offered. Choose another one.')
      const visit = {
        id: db.nextVisitId++,
        spaceId: found.id,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        mode: slot.mode,
        meetingLink: null,
        status: 'scheduled',
        spaceExists: null,
        matchesPhotos: null,
        capacityRealistic: null,
        notes: '',
        completedAt: null,
      }
      db.visits.push(visit)
      found.status = 'visit_scheduled'
      return { visit: visitView(visit) }
    },
  },
  {
    method: 'delete',
    path: '/spaces/:id/visit',
    handler: ({ params }) => {
      const found = ownSpace(params.id)
      const visit = activeVisit(found.id)
      if (!visit) fail(404, 'No visit is booked for this space.')
      if (visit.startsAt <= new Date().toISOString()) {
        fail(409, "The visit time has started, so it can't be cancelled.")
      }
      visit.status = 'cancelled' // the time is free again
      found.status = 'awaiting_visit'
      return { space: found }
    },
  },
  {
    method: 'get',
    path: '/visit-slots/available',
    handler: () => {
      currentUser()
      return { items: officeHourSlots().filter((s) => !timeTaken(s.startsAt)) }
    },
  },

  // ---------- Phase 1.F: verification visits (admin side) ----------
  {
    method: 'get',
    path: '/admin/spaces',
    handler: () => {
      currentAdmin()
      const items = db.spaces
        .filter((s) => ['awaiting_visit', 'visit_scheduled'].includes(s.status))
        .sort((a, b) => a.ownershipDeclaredAt.localeCompare(b.ownershipDeclaredAt)) // waiting longest first
        .map((s) => {
          const visit = activeVisit(s.id)
          const owner = db.users.find((u) => u.id === s.ownerId)
          return {
            id: s.id,
            title: s.title,
            status: s.status,
            categoryName: categoryName(s),
            capacity: s.capacity,
            submittedAt: s.ownershipDeclaredAt,
            owner: { id: owner.id, fullName: owner.fullName },
            visit: visit ? { startsAt: visit.startsAt, mode: visit.mode } : null,
          }
        })
      return { items, total: items.length }
    },
  },
  {
    method: 'get',
    path: '/admin/spaces/:id',
    handler: ({ params }) => {
      currentAdmin()
      return { space: adminSpaceView(findSpace(params.id)) }
    },
  },
  {
    method: 'post',
    path: '/admin/spaces/:id/reject',
    handler: ({ params, data }) => {
      currentAdmin()
      const found = findSpace(params.id)
      if (!['awaiting_visit', 'visit_scheduled'].includes(found.status)) fail(409, 'This space is not waiting for a visit.')
      if (!data.reason || !data.reason.trim()) fail(400, 'Please fix the highlighted fields.', { reason: 'Write a reason.' })
      const visit = activeVisit(found.id)
      if (visit) visit.status = 'cancelled' // frees the slot for another owner
      found.status = 'rejected'
      found.rejectionReason = data.reason.trim()
      return { space: adminSpaceView(found) }
    },
  },
  {
    method: 'get',
    path: '/admin/visit-hours',
    handler: () => {
      currentAdmin()
      return { hours: db.visitHours }
    },
  },
  {
    method: 'put',
    path: '/admin/visit-hours',
    handler: ({ data }) => {
      currentAdmin()
      for (const range of data.hours) {
        if (!['in_person', 'video'].includes(range.mode)) fail(400, 'Each range needs a visit type.')
        if (minutesOf(range.startTime) % 30 || minutesOf(range.endTime) % 30) fail(400, 'Times must be on :00 or :30.')
        if (minutesOf(range.endTime) <= minutesOf(range.startTime)) fail(400, 'Each range must end after it starts.')
        const sameDay = data.hours.filter((r) => r !== range && r.dayOfWeek === range.dayOfWeek)
        if (sameDay.some((r) => rangesOverlap(r, range))) fail(400, 'Two ranges on the same day overlap.')
      }
      // A booked visit that hasn't started must stay inside office hours of its own type.
      const now = new Date().toISOString()
      for (const visit of db.visits.filter((v) => v.status === 'scheduled' && v.startsAt > now)) {
        const { dayOfWeek, minutes } = sulaimaniWeekTime(visit.startsAt)
        const covered = data.hours.some(
          (r) =>
            r.dayOfWeek === dayOfWeek && r.mode === visit.mode &&
            minutesOf(r.startTime) <= minutes && minutes + 30 <= minutesOf(r.endTime),
        )
        if (!covered) {
          const title = db.spaces.find((s) => s.id === visit.spaceId).title
          fail(
            409,
            `These hours remove a booked visit: ${title}, ${formatDate(visit.startsAt)} at ${formatTime(visit.startsAt)} ` +
              `(${visit.mode === 'video' ? 'Video call' : 'In person'}). Keep that time until the visit has passed.`,
          )
        }
      }
      db.visitHours = data.hours.map(({ dayOfWeek, startTime, endTime, mode }) => ({ dayOfWeek, startTime, endTime, mode }))
      return { hours: db.visitHours }
    },
  },
  {
    method: 'get',
    path: '/admin/visits',
    handler: () => {
      currentAdmin()
      // Every booked visit still waiting for a result, also past ones, soonest first.
      const items = db.visits
        .filter((v) => v.status === 'scheduled')
        .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
        .map((v) => ({
          id: v.id,
          startsAt: v.startsAt,
          endsAt: v.endsAt,
          mode: v.mode,
          spaceTitle: db.spaces.find((s) => s.id === v.spaceId).title,
        }))
      return { items }
    },
  },
  {
    method: 'get',
    path: '/admin/visits/:id',
    handler: ({ params }) => {
      currentAdmin()
      return { visit: adminVisitView(findVisit(params.id)) }
    },
  },
  {
    method: 'patch',
    path: '/admin/visits/:id',
    handler: ({ params, data }) => {
      currentAdmin()
      const visit = findVisit(params.id)
      if (visit.mode !== 'video') fail(400, 'Only video calls have a meeting link.')
      const link = (data.meetingLink || '').trim()
      if (!/^https?:\/\/\S+$/.test(link)) {
        fail(400, 'Please fix the highlighted fields.', { meetingLink: 'Enter a full link starting with https://' })
      }
      visit.meetingLink = link
      return { visit: adminVisitView(visit) }
    },
  },
  {
    method: 'post',
    path: '/admin/visits/:id/complete',
    handler: ({ params, data }) => {
      currentAdmin()
      const visit = findVisit(params.id)
      if (visit.status !== 'scheduled') fail(409, 'This visit already has a result.')
      if (!['approved', 'rejected'].includes(data.result)) fail(400, 'Choose approve or reject.')
      const allChecked = data.spaceExists === true && data.matchesPhotos === true && data.capacityRealistic === true
      if (data.result === 'approved' && !allChecked) fail(400, 'Every checklist item must be ticked to approve.')
      const notes = (data.notes || '').trim()
      if (data.result === 'rejected' && !notes) {
        fail(400, 'Please fix the highlighted fields.', { notes: 'Write what the owner should fix.' })
      }

      Object.assign(visit, {
        status: data.result,
        spaceExists: Boolean(data.spaceExists),
        matchesPhotos: Boolean(data.matchesPhotos),
        capacityRealistic: Boolean(data.capacityRealistic),
        notes,
        completedAt: new Date().toISOString(),
      })
      const found = db.spaces.find((s) => s.id === visit.spaceId)
      if (data.result === 'approved') {
        found.status = 'published'
        found.rejectionReason = null
        found.publishedAt = found.publishedAt || visit.completedAt
        // PLAN.md decision 4: the first approved visit makes a user an owner (an admin stays admin).
        const owner = db.users.find((u) => u.id === found.ownerId)
        if (owner.role === 'user') owner.role = 'owner'
      } else {
        found.status = 'rejected'
        found.rejectionReason = notes
      }
      return { visit: adminVisitView(visit) }
    },
  },

  {
    method: 'delete',
    path: '/spaces/:id',
    handler: ({ params }) => {
      ownSpace(params.id).status = 'deleted' // soft delete; the mock has no bookings yet, so never 409
      return { ok: true }
    },
  },
]

// The fields an owner may change with PATCH /spaces/:id.
const EDITABLE_SPACE_FIELDS = [
  'title', 'description', 'categoryId', 'capacity', 'areaM2', 'city', 'lat', 'lng', 'landmark', 'addressText',
  'amenityIds', 'extraFeatures', 'hourlyPriceIqd', 'securityDepositIqd', 'paymentTiming', 'houseRules',
  'minHours', 'maxHours', 'advanceNoticeHours', 'bufferMinutes',
]

// "17:30" -> 1050 minutes after midnight, "24:00" -> 1440
function minutesOf(time) {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))
}

function rangesOverlap(a, b) {
  return minutesOf(a.startTime) < minutesOf(b.endTime) && minutesOf(b.startTime) < minutesOf(a.endTime)
}

// The logged-in user's own space (or any space for an admin); 404 otherwise, like the backend.
function ownSpace(id) {
  const user = currentUser()
  const found = db.spaces.find((s) => s.id === Number(id) && s.status !== 'deleted')
  if (!found || (found.ownerId !== user.id && user.role !== 'admin')) fail(404, 'Space not found.')
  return found
}

// What submitting needs (PLAN.md, POST /spaces/:id/submit), as field errors.
function missingForSubmit(found, ownershipDeclared) {
  const missing = {}
  if (!found.categoryId) missing.categoryId = 'Choose a category.'
  if (!found.capacity) missing.capacity = 'Enter how many people fit.'
  if (found.lat === null) missing.location = 'Put the pin on the building entrance.'
  if (!found.landmark.trim()) missing.landmark = 'Add a nearby landmark.'
  if (!found.hourlyPriceIqd) missing.hourlyPriceIqd = 'Enter the hourly price.'
  if (found.photos.length === 0) missing.photos = 'Add at least one photo.'
  if (!ownershipDeclared) missing.ownershipDeclared = 'Tick this box to submit.'
  return missing
}

function categoryName(s) {
  const category = db.categories.find((c) => c.id === s.categoryId)
  return category ? category.name : null
}

// One card on the host dashboard. `visit` is set while a visit is booked.
function spaceCard(s) {
  const cover = [...s.photos].sort((a, b) => a.position - b.position)[0]
  const visit = activeVisit(s.id)
  return {
    id: s.id,
    title: s.title,
    status: s.status,
    categoryName: categoryName(s),
    capacity: s.capacity,
    city: s.city,
    hourlyPriceIqd: s.hourlyPriceIqd,
    coverPhotoUrl: cover ? cover.url : null,
    rejectionReason: s.rejectionReason,
    publishedAt: s.publishedAt,
    updatedAt: s.updatedAt,
    visit: visit ? { startsAt: visit.startsAt, mode: visit.mode } : null,
  }
}

// Any space that isn't deleted, for admin routes; 404 otherwise.
function findSpace(id) {
  const found = db.spaces.find((s) => s.id === Number(id) && s.status !== 'deleted')
  if (!found) fail(404, 'Space not found.')
  return found
}

// A space opened from the admin's "Spaces before visit" queue: the full space plus
// names for its category and amenities, the owner, and the booked visit (if any).
function adminSpaceView(s) {
  const owner = db.users.find((u) => u.id === s.ownerId)
  const visit = activeVisit(s.id)
  return {
    ...s,
    categoryName: categoryName(s),
    amenityNames: db.amenities.filter((a) => s.amenityIds.includes(a.id)).map((a) => a.name),
    submittedAt: s.ownershipDeclaredAt,
    owner: { id: owner.id, fullName: owner.fullName, phone: owner.phone, identityStatus: owner.identityStatus },
    visit: visit ? visitView(visit) : null,
  }
}

// ---------- Visit helpers ----------
const BOOKING_WINDOW_DAYS = 7 // owners can book visits up to 1 week ahead

// A moment -> its Sulaimani weekday (0 = Sunday) and minutes after midnight (UTC+3, no daylight saving).
function sulaimaniWeekTime(isoString) {
  const local = new Date(new Date(isoString).getTime() + 3 * 60 * 60 * 1000)
  return { dayOfWeek: local.getUTCDay(), minutes: local.getUTCHours() * 60 + local.getUTCMinutes() }
}

// Every 30-minute visit time the office hours give from now until 1 week ahead, soonest first:
// [{ startsAt, endsAt, mode }]. Taken times are still included.
function officeHourSlots() {
  const now = Date.now()
  const end = now + BOOKING_WINDOW_DAYS * 24 * 60 * 60 * 1000
  const slots = []
  for (let day = 0; day <= BOOKING_WINDOW_DAYS; day++) {
    // Sulaimani midnight of that day, as a UTC time
    const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Baghdad' }).format(new Date(now + day * 86400000))
    const midnight = new Date(`${date}T00:00:00+03:00`).getTime()
    const weekday = new Date(midnight + 12 * 60 * 60 * 1000).getUTCDay()
    for (const range of db.visitHours.filter((r) => r.dayOfWeek === weekday)) {
      for (let m = minutesOf(range.startTime); m + 30 <= minutesOf(range.endTime); m += 30) {
        const start = midnight + m * 60000
        if (start > now && start < end) {
          slots.push({
            startsAt: new Date(start).toISOString(),
            endsAt: new Date(start + 30 * 60000).toISOString(),
            mode: range.mode,
          })
        }
      }
    }
  }
  return slots.sort((a, b) => a.startsAt.localeCompare(b.startsAt))
}

// A time is taken while a visit that isn't cancelled starts then.
function timeTaken(startsAt) {
  return db.visits.some((v) => v.startsAt === startsAt && v.status !== 'cancelled')
}

// The visit a space has booked and not yet had (at most one).
function activeVisit(spaceId) {
  return db.visits.find((v) => v.spaceId === spaceId && v.status === 'scheduled') || null
}

function findVisit(id) {
  const visit = db.visits.find((v) => v.id === Number(id))
  if (!visit) fail(404, 'Visit not found.')
  return visit
}

// What the owner sees about their visit.
function visitView(visit) {
  const { id, spaceId, startsAt, endsAt, mode, meetingLink, status, spaceExists, matchesPhotos, capacityRealistic, notes, completedAt } = visit
  return { id, spaceId, startsAt, endsAt, mode, meetingLink, status, spaceExists, matchesPhotos, capacityRealistic, notes, completedAt }
}

// A visit opened by the admin: the visit, plus enough about the space and owner to do it.
function adminVisitView(visit) {
  const s = db.spaces.find((sp) => sp.id === visit.spaceId)
  const owner = db.users.find((u) => u.id === s.ownerId)
  return {
    ...visitView(visit),
    space: {
      id: s.id,
      title: s.title,
      categoryName: categoryName(s),
      capacity: s.capacity,
      addressText: s.addressText,
      landmark: s.landmark,
      photos: [...s.photos].sort((a, b) => a.position - b.position),
    },
    owner: { id: owner.id, fullName: owner.fullName, phone: owner.phone },
  }
}

// The logged-in user, or a 401 like the backend gives without a valid cookie.
function currentUser() {
  const user = db.users.find((u) => u.id === db.currentUserId)
  if (!user) fail(401, 'Please log in.')
  return user
}

// The logged-in user if they are an admin; 403 otherwise.
function currentAdmin() {
  const user = currentUser()
  if (user.role !== 'admin') fail(403, 'Only admins can do this.')
  return user
}

function findSubmission(id) {
  const submission = db.identityVerifications.find((v) => v.id === Number(id))
  if (!submission) fail(404, 'Submission not found.')
  return submission
}

function latestSubmission(userId) {
  const mine = db.identityVerifications.filter((v) => v.userId === userId)
  return mine[mine.length - 1] || null
}

// What the owner sees about their own submission (never the photo links).
function ownView(submission) {
  const { id, status, rejectionReason, createdAt, reviewedAt } = submission
  return { id, status, rejectionReason, createdAt, reviewedAt }
}

// One row of the admin queue.
function adminListView(submission) {
  const user = db.users.find((u) => u.id === submission.userId)
  const earlier = db.identityVerifications.filter((v) => v.userId === user.id && v.id < submission.id)
  return {
    ...ownView(submission),
    isResubmission: earlier.length > 0,
    user: { id: user.id, fullName: user.fullName, email: user.email },
  }
}

// One submission opened by the admin: the row, more about the user, the last rejection and the photo links.
function adminDetailView(submission) {
  const user = db.users.find((u) => u.id === submission.userId)
  const earlier = db.identityVerifications.filter((v) => v.userId === user.id && v.id < submission.id)
  const lastRejected = earlier.filter((v) => v.status === 'rejected').pop()
  return {
    ...adminListView(submission),
    previousRejectionReason: lastRejected ? lastRejected.rejectionReason : null,
    idFrontUrl: submission.idFrontUrl,
    idBackUrl: submission.idBackUrl,
    user: {
      id: user.id,
      fullName: user.fullName,
      email: user.email,
      phone: user.phone,
      emailVerified: user.emailVerified,
      profilePhotoUrl: user.profilePhotoUrl,
      createdAt: user.createdAt,
    },
  }
}

// A copy of the user without the password, which the real API never sends.
function publicUser(user) {
  const copy = { ...user }
  delete copy.password
  return copy
}

// Throws the same kind of error apiCall throws for a real failed request.
export function fail(status, message, fields = {}) {
  const error = new Error(message)
  error.status = status
  error.fields = fields
  throw error
}

// Returns a function that runs the matching mock, or null if there is no mock for this URL.
export function findMockHandler(method, url) {
  const path = url.split('?')[0]
  for (const route of routes) {
    if (route.method !== method.toLowerCase()) continue
    const params = matchPath(route.path, path)
    if (params) {
      return async (data, query) => {
        await new Promise((resolve) => setTimeout(resolve, MOCK_DELAY_MS))
        // Copy the result so pages can't accidentally change the fake database.
        return structuredClone(route.handler({ params, data, query: query || {} }))
      }
    }
  }
  return null
}

// matchPath('/spaces/:id', '/spaces/7') -> { id: '7' };  no match -> null
function matchPath(pattern, path) {
  const patternParts = pattern.split('/')
  const pathParts = path.split('/')
  if (patternParts.length !== pathParts.length) return null

  const params = {}
  for (let i = 0; i < patternParts.length; i++) {
    if (patternParts[i].startsWith(':')) params[patternParts[i].slice(1)] = pathParts[i]
    else if (patternParts[i] !== pathParts[i]) return null
  }
  return params
}
