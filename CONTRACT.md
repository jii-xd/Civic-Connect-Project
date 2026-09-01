CONTRACT — CivicConnect AI
==========================
Single source of truth for cross-layer agreement. Backend, frontend, and ML
service MUST all conform to this file. If you change something here, change it
in every layer.

--------------------------------------------------------------------------
1. ENUMS
--------------------------------------------------------------------------
ROLE            = CITIZEN | OFFICER | ADMIN

STATUS          = PROCESSING | SUBMITTED | ACKNOWLEDGED | IN_PROGRESS
                | RESOLVED | CLOSED | MERGED | FAILED
  PROCESSING : created, AI pipeline running, not publicly listed
  MERGED     : judged duplicate, never public, points at duplicateOf
  FAILED     : pipeline hard-failed; admin can retry

Allowed status transitions (officer/admin):
  SUBMITTED    -> ACKNOWLEDGED, CLOSED
  ACKNOWLEDGED -> IN_PROGRESS, CLOSED
  IN_PROGRESS  -> RESOLVED, CLOSED
  RESOLVED     -> CLOSED, IN_PROGRESS   (reopen)
  CLOSED       -> (terminal)
  PROCESSING / MERGED / FAILED -> not officer-changeable

SEVERITY        = LOW | MEDIUM | HIGH | CRITICAL
URGENCY         = LOW | MEDIUM | HIGH | CRITICAL
DUPLICATE_BAND  = DUPLICATE | POSSIBLE | NEW
CLASSIFICATION_STATE = PENDING | DONE | FAILED

--------------------------------------------------------------------------
2. CATEGORY TAXONOMY  (category -> subcategories)
--------------------------------------------------------------------------
ROAD_DAMAGE          : POTHOLE, CRACKED_ROAD, DAMAGED_FOOTPATH,
                       ROAD_SUBSIDENCE, MISSING_MANHOLE_COVER
GARBAGE              : OVERFLOWING_BIN, UNCOLLECTED_GARBAGE,
                       ILLEGAL_DUMPING, DEAD_ANIMAL
DRAINAGE             : BLOCKED_STORMWATER_DRAIN, WATERLOGGING,
                       BROKEN_DRAIN_COVER
SEWAGE               : SEWAGE_OVERFLOW, SEWAGE_LEAK, BLOCKED_SEWER_LINE
WATER_SUPPLY         : NO_WATER_SUPPLY, WATER_LEAK, CONTAMINATED_WATER,
                       BURST_PIPELINE
STREETLIGHT          : LIGHT_NOT_WORKING, LIGHT_ALWAYS_ON,
                       DAMAGED_LIGHT_POLE
ELECTRICITY          : POWER_OUTAGE, HANGING_WIRE, TRANSFORMER_ISSUE,
                       ELECTRIC_POLE_DAMAGE
TRAFFIC              : SIGNAL_NOT_WORKING, MISSING_SIGNAGE,
                       ILLEGAL_PARKING, ROAD_OBSTRUCTION
PUBLIC_INFRASTRUCTURE: DAMAGED_BUS_SHELTER, DAMAGED_PARK,
                       BROKEN_PUBLIC_TOILET, DAMAGED_BRIDGE
POLLUTION            : AIR_POLLUTION, WATER_POLLUTION, NOISE_POLLUTION,
                       INDUSTRIAL_WASTE
PUBLIC_TRANSPORT     : BUS_ISSUE, METRO_ISSUE, RAILWAY_ISSUE
FOOD_SAFETY          : UNHYGIENIC_FOOD_STALL, ADULTERATION
OTHER                : OTHER

--------------------------------------------------------------------------
3. DEPARTMENTS (16, seeded) — code : name
--------------------------------------------------------------------------
GCC_GENERAL    : Greater Chennai Corporation - General
GCC_ELECTRICAL : GCC Electrical Wing
GCC_SWD        : GCC Stormwater Drain Department
GCC_WORKS      : GCC Works & Bridges Department
CMWSSB         : Chennai Metro Water Supply & Sewerage Board
TN_HIGHWAYS    : Tamil Nadu Highways Department
TANGEDCO       : Tamil Nadu Generation & Distribution Corporation
CMDA           : Chennai Metropolitan Development Authority
WRD            : Water Resources Department
GCTP           : Greater Chennai Traffic Police
TNPCB          : Tamil Nadu Pollution Control Board
TN_FOOD_SAFETY : Tamil Nadu Food Safety Department
MTC            : Metropolitan Transport Corporation
CMRL           : Chennai Metro Rail Limited
SOUTHERN_RAIL  : Southern Railway
TN_PWD         : Tamil Nadu Public Works Department

GCC_GENERAL is the fallback for unroutable / unclassified complaints.

--------------------------------------------------------------------------
4. REST API
--------------------------------------------------------------------------
Base: /api    Auth: Authorization: Bearer <jwt>
Envelope: success -> { "success": true, "data": ... }
          error   -> { "success": false, "error": { "message", "code", "details"? } }
Paginated data -> { "items": [...], "page", "limit", "total", "hasMore" }

AUTH
  POST   /api/auth/register        {name,email,password,phone?}        -> 201 {token,user}
  POST   /api/auth/login           {email,password}                    -> 200 {token,user}
  GET    /api/auth/me                                                  -> 200 {user}

COMPLAINTS (citizen)
  POST   /api/complaints           multipart: title, description,
                                   latitude, longitude, address?,
                                   image?(file), audio?(file)
                                   header: Idempotency-Key
                                   -> 202 {complaintId, status:"PROCESSING", room}
  POST   /api/complaints/check-duplicate  {title,description,latitude,longitude,category?}
                                   -> 200 {band, finalScore, candidates[]}
  GET    /api/complaints/nearby?lat&lng&radius&category&status&severity&days&page&limit
                                   -> 200 paginated (each item has distanceMeters)
  GET    /api/complaints/search?q&page&limit    (hybrid BM25+semantic+RRF+rerank)
                                   -> 200 paginated (each item has relevanceScore)
  GET    /api/complaints/my?status&page&limit  -> 200 paginated
  GET    /api/complaints/:id                    -> 200 {complaint, statusHistory[], hasUpvoted, commentCount}
  GET    /api/complaints/:id/status             -> 200 {status, processing}  (pipeline poll fallback)

COMMUNITY
  POST   /api/complaints/:id/upvote     -> 200 {supportCount, hasUpvoted:true}
  DELETE /api/complaints/:id/upvote     -> 200 {supportCount, hasUpvoted:false}
  GET    /api/complaints/:id/comments?page&limit -> 200 paginated
  POST   /api/complaints/:id/comments   {text} -> 201 {comment}

NOTIFICATIONS
  GET    /api/notifications?unreadOnly&page&limit -> 200 paginated + {unreadCount}
  PATCH  /api/notifications/:id/read              -> 200 {notification}
  PATCH  /api/notifications/read-all              -> 200 {updated}

OFFICER  (role OFFICER|ADMIN; always scoped to req.user.departmentId)
  GET    /api/officer/dashboard   -> 200 {counts:{total,new,acknowledged,inProgress,resolved,closed,highPriority}, recent[]}
  GET    /api/officer/complaints?status&severity&category&sort&page&limit -> 200 paginated
  GET    /api/officer/complaints/:id -> 200 same shape as complaint detail + duplicates[]
  PATCH  /api/officer/complaints/:id/status
           multipart|json: status, remark?, image?(file) -> 200 {complaint, statusHistory[]}

ADMIN  (role ADMIN)
  GET    /api/admin/dashboard  -> 200 {totals, byDepartment[], byCategory[], byStatus[],
                                       overTime[], resolutionRate, avgResolutionHours,
                                       duplicateStats}
  GET    /api/admin/complaints?...   -> 200 paginated (all departments)
  GET    /api/admin/users?role&page&limit -> 200 paginated
  PATCH  /api/admin/users/:id        {role?,departmentId?,active?} -> 200 {user}
  GET    /api/admin/departments      -> 200 {items:[...]}
  POST   /api/admin/departments      {name,code,supportedCategories,...} -> 201
  PATCH  /api/admin/departments/:id  -> 200 {department}
  PATCH  /api/admin/complaints/:id/department {departmentId, reason} -> 200 {complaint}
  POST   /api/admin/complaints/:id/reprocess -> 202 {complaintId}

DEPARTMENTS (public, authed)
  GET    /api/departments        -> 200 {items:[...]}
  GET    /api/departments/:id    -> 200 {department}

META
  GET    /api/meta/taxonomy      -> 200 {categories:{CATEGORY:[SUBCATEGORY,...]}, severities, statuses}
  GET    /health                 -> 200 {status, mongo, queue, ml}

--------------------------------------------------------------------------
5. SOCKET.IO
--------------------------------------------------------------------------
Handshake: io(url, { auth: { token } })   -- JWT required, verified server-side.
Client emits:
  join   { room }     -> server authorizes, then joins (ack: {ok} | {error})
  leave  { room }
  typing { complaintId }

Room naming + who may join:
  user:{userId}            owner only (auto-joined on connect)
  complaint:{complaintId}  any authenticated user
  department:{deptId}      OFFICER of that dept, or ADMIN
  locality:{localityId}    any authenticated user
  admin:metrics            ADMIN only

Server events (payloads):
  complaint:progress      {complaintId, stage, stageIndex, totalStages, status:"running"|"done"|"failed", data?, ms}
                          stage in: transcription|classification|embedding|duplicate|routing|persist
  complaint:submitted     {complaint}
  complaint:duplicateFound{complaintId, band, finalScore, components, reason, existing:{...}, distanceMeters}
  complaint:failed        {complaintId, stage, message}
  complaint:created       {complaint}
  complaint:statusChanged {complaintId, oldStatus, newStatus, changedBy:{id,name,role}, remark?, imageUrl?, at}
  complaint:resolved      {complaintId, resolvedAt}
  complaint:supported     {complaintId, supportCount, delta}
  comment:new             {complaintId, comment}
  comment:typing          {complaintId, userId, name}
  notification:new        {notification, unreadCount}
  presence:update         {complaintId, viewers}
  metrics:update          {totals, byStatus}

--------------------------------------------------------------------------
6. ML SERVICE (Python FastAPI, internal only)
--------------------------------------------------------------------------
  GET  /health        -> {status, loaded:{embed,rerank,image,transcribe,classify}}
  POST /embed         {texts:[str]}                    -> {embeddings:[[float]], dim, model}
  POST /rerank        {query:str, documents:[str]}     -> {scores:[float], model}
                       score normalized to [0,1]
  POST /image-embed   multipart file  OR {imageUrl}    -> {embedding:[float], dim, model}
  POST /transcribe    multipart file                   -> {text, language, durationSec, model}
  POST /classify      {text, categories:[str]}         -> {labels:[{label,score}], model}

Node treats every ML call as failable: timeout + circuit breaker -> documented
fallback (see plan section 5.2). ML_ENABLED=false disables the service entirely
and the app runs on rule-based classification + BM25 lexical search.

--------------------------------------------------------------------------
7. DUPLICATE SCORING
--------------------------------------------------------------------------
finalScore = wR*reranker + wH*hybrid + wI*image + wL*location   (weights renormalized
             over available signals only; all components in [0,1])
defaults: wR=0.45 wH=0.20 wI=0.20 wL=0.15
bands:    finalScore >= 0.80 -> DUPLICATE
          0.55 <= s < 0.80   -> POSSIBLE
          s < 0.55           -> NEW
locationScore = 1 - (distanceMeters / geoRadiusMeters), clamped [0,1]
Hard gate: only complaints within DUP_GEO_RADIUS_M (default 100m) are candidates,
so distant look-alikes can never merge. Category mismatch applies a penalty
(DUP_CATEGORY_MISMATCH_PENALTY, default 0.15) rather than an exclusion.
