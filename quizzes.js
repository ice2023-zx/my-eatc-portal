// EASTC Quizzes & Assignments - loads real records from Supabase
(function () {
  var courseGrid = document.getElementById('assessmentCourseGrid');
  var statusEl = document.getElementById('assessmentStatus');
  var detailSection = document.getElementById('assessmentDetail');
  var coursesSection = document.getElementById('assessmentCourses');
  var titleEl = document.getElementById('assessmentCourseTitle');
  var metaEl = document.getElementById('assessmentCourseMeta');
  var bodyEl = document.getElementById('assessmentBody');
  var backBtn = document.getElementById('backToAssessmentCourses');
  var regInput = document.getElementById('regNumberInput');
  var checkBtn = document.getElementById('checkSubmissionsBtn');
  var submissionNote = document.getElementById('submissionStatusNote');

  var COURSE_CATALOG = [
    { name: 'Introduction to Computer Science', code: 'CS101' },
    { name: 'Mathematics for Computing', code: 'MATH101' },
    { name: 'Communication Skills', code: 'COM101' },
    { name: 'Principles of Accounting', code: 'ACC101' },
    { name: 'Statistics I', code: 'STAT101' },
    { name: 'Statistics II', code: 'STAT201' },
    { name: 'Programming Fundamentals', code: 'CS102' },
    { name: 'Database Systems', code: 'CS201' },
    { name: 'Web Development', code: 'CS202' },
    { name: 'Operating Systems', code: 'CS203' },
    { name: 'Computer Networks', code: 'CS204' },
    { name: 'Information Systems Management', code: 'ICT201' },
    { name: 'Research Methods', code: 'RES301' },
    { name: 'Economics', code: 'ECO101' },
    { name: 'Business Law', code: 'LAW101' }
  ];

  var currentCourse = null;
  var currentAssessments = [];

  function normalizeCode(code) { return String(code || '').trim().toUpperCase(); }
  function esc(v) { return v == null ? '' : String(v); }

  function formatDeadline(value) {
    if (!value) return '-';
    var d = new Date(value);
    if (isNaN(d.getTime())) return esc(value);
    return d.toLocaleString(undefined, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function buildCourseList(dbCourses) {
    // Prefer real database courses. Fill up to exactly 15 cards with the standard catalog
    // when the database has fewer courses. Timetable/assessment records always come from the database.
    var list = (dbCourses || []).slice(0, 15).map(function (c) {
      return { id: c.id, name: c.name, code: c.code, fromDb: true };
    });
    var usedCodes = {};
    list.forEach(function (c) { usedCodes[normalizeCode(c.code)] = true; });

    COURSE_CATALOG.forEach(function (entry) {
      if (list.length >= 15) return;
      if (!usedCodes[normalizeCode(entry.code)]) {
        list.push({ id: null, name: entry.name, code: entry.code, fromDb: false });
        usedCodes[normalizeCode(entry.code)] = true;
      }
    });

    COURSE_CATALOG.forEach(function (entry) {
      if (list.length >= 15) return;
      list.push({ id: null, name: entry.name, code: entry.code, fromDb: false });
    });

    return list.slice(0, 15);
  }

  function renderCourses(courses) {
    courseGrid.innerHTML = '';
    courses.forEach(function (course) {
      var card = document.createElement('div');
      card.className = 'course-card';

      var h3 = document.createElement('h3');
      h3.textContent = course.name;

      var p = document.createElement('p');
      p.textContent = 'Course code: ' + course.code;

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = 'View Quizzes & Assignments';
      btn.addEventListener('click', function () { openCourse(course); });

      card.append(h3, p, btn);
      courseGrid.appendChild(card);
    });
  }

  function showTableMessage(message, colspan) {
    bodyEl.innerHTML = '';
    var tr = document.createElement('tr');
    var td = document.createElement('td');
    td.colSpan = colspan || 6;
    td.className = 'empty-cell';
    td.textContent = message;
    tr.appendChild(td);
    bodyEl.appendChild(tr);
  }

  function statusPill(status) {
    var span = document.createElement('span');
    var normalized = (status || 'pending').toLowerCase();
    span.className = 'status-pill status-' + normalized;
    span.textContent = normalized;
    return span;
  }

  function renderAssessments(assessments, submissionMap) {
    bodyEl.innerHTML = '';
    if (!assessments || assessments.length === 0) {
      showTableMessage('No quizzes or assignments found for this course yet.');
      return;
    }

    assessments.forEach(function (a) {
      var sub = submissionMap ? submissionMap[a.id] : null;
      var tr = document.createElement('tr');

      var typeTd = document.createElement('td');
      typeTd.setAttribute('data-label', 'Type');
      typeTd.textContent = a.type ? (a.type.charAt(0).toUpperCase() + a.type.slice(1)) : '-';

      var titleTd = document.createElement('td');
      titleTd.setAttribute('data-label', 'Title');
      var titleStrong = document.createElement('div');
      titleStrong.textContent = a.title || '-';
      titleStrong.style.fontWeight = '600';
      titleStrong.style.color = '#fff';
      titleTd.appendChild(titleStrong);
      if (a.description) {
        var desc = document.createElement('div');
        desc.textContent = a.description;
        desc.style.color = 'rgba(232,242,255,.72)';
        desc.style.fontSize = '12px';
        desc.style.marginTop = '4px';
        titleTd.appendChild(desc);
      }

      var deadlineTd = document.createElement('td');
      deadlineTd.setAttribute('data-label', 'Deadline');
      deadlineTd.textContent = formatDeadline(a.deadline);

      var marksTd = document.createElement('td');
      marksTd.setAttribute('data-label', 'Total Marks');
      marksTd.textContent = (a.total_marks != null && a.total_marks !== '') ? esc(a.total_marks) : '-';

      var statusTd = document.createElement('td');
      statusTd.setAttribute('data-label', 'Submission Status');
      var statusValue = sub ? sub.status : (submissionMap ? 'missing' : 'not checked');
      if (statusValue === 'not checked') {
        statusTd.textContent = 'Enter reg. number';
        statusTd.style.color = 'rgba(232,242,255,.65)';
      } else {
        statusTd.appendChild(statusPill(statusValue));
      }

      var scoreTd = document.createElement('td');
      scoreTd.setAttribute('data-label', 'Marks');
      if (sub && sub.marks != null && sub.marks !== '') {
        scoreTd.textContent = esc(sub.marks) + (a.total_marks != null ? ' / ' + esc(a.total_marks) : '');
      } else if (sub && sub.status === 'submitted') {
        scoreTd.textContent = 'Awaiting grade';
      } else if (submissionMap) {
        scoreTd.textContent = '-';
      } else {
        scoreTd.textContent = '-';
      }

      tr.append(typeTd, titleTd, deadlineTd, marksTd, statusTd, scoreTd);
      bodyEl.appendChild(tr);
    });
  }

  async function loadSubmissions(assessments, regNumber) {
    var map = {};
    if (!regNumber) return null;
    var ids = assessments.map(function (a) { return a.id; }).filter(Boolean);
    if (ids.length === 0) return map;

    var res = await eastcSupabase
      .from('assessment_submissions')
      .select('assessment_id, status, marks, submitted_at, feedback, registration_number')
      .eq('registration_number', regNumber)
      .in('assessment_id', ids);

    if (res.error) {
      console.error(res.error);
      if (/relation .* does not exist|Could not find the table/i.test(res.error.message || '')) {
        throw new Error('Submissions table not found. Run database-setup.sql in Supabase SQL Editor.');
      }
      throw new Error(res.error.message || 'Could not load submissions.');
    }

    (res.data || []).forEach(function (row) { map[row.assessment_id] = row; });
    return map;
  }

  async function refreshAssessments() {
    if (!currentCourse) return;
    var regNumber = regInput.value.trim();
    if (regNumber) localStorage.setItem('eastc_reg_number', regNumber);

    if (!currentAssessments.length) {
      renderAssessments([], null);
      return;
    }

    if (!regNumber) {
      submissionNote.textContent = 'Showing assessments from the database. Enter your registration number to load your submission status and marks.';
      renderAssessments(currentAssessments, null);
      return;
    }

    submissionNote.textContent = 'Loading submission status for ' + regNumber + '...';
    try {
      var map = await loadSubmissions(currentAssessments, regNumber);
      var found = Object.keys(map).length;
      submissionNote.textContent = 'Showing real submission records for ' + regNumber + '. ' + found + ' submission record(s) found for this course.';
      renderAssessments(currentAssessments, map);
    } catch (err) {
      console.error(err);
      submissionNote.textContent = 'Could not load submission records: ' + err.message;
      renderAssessments(currentAssessments, null);
    }
  }

  async function openCourse(course) {
    currentCourse = course;
    currentAssessments = [];
    coursesSection.style.display = 'none';
    detailSection.style.display = 'block';
    titleEl.textContent = course.name + ' - Quizzes & Assignments';
    metaEl.textContent = 'Course code: ' + course.code;
    submissionNote.textContent = 'Loading assessments from database...';
    showTableMessage('Loading quizzes and assignments...');

    var savedReg = localStorage.getItem('eastc_reg_number') || '';
    if (!regInput.value && savedReg) regInput.value = savedReg;

    try {
      if (!course.id) {
        showTableMessage('This course is not yet linked to a database record. Run database-setup.sql to add it.');
        submissionNote.textContent = 'Course record not found in database.';
        return;
      }

      var res = await eastcSupabase
        .from('assessments')
        .select('id, course_id, type, title, description, deadline, total_marks, created_at')
        .eq('course_id', course.id)
        .order('deadline', { ascending: true });

      if (res.error) {
        console.error(res.error);
        if (/relation .* does not exist|Could not find the table/i.test(res.error.message || '')) {
          showTableMessage('Assessments table not found. Run database-setup.sql in Supabase SQL Editor to create it.');
          submissionNote.textContent = 'Database setup required. See database-setup.sql.';
        } else {
          showTableMessage('Could not load assessments: ' + res.error.message);
          submissionNote.textContent = 'Could not load assessments.';
        }
        return;
      }

      currentAssessments = res.data || [];
      await refreshAssessments();
    } catch (err) {
      console.error(err);
      showTableMessage('Could not load assessments. Please check your connection and try again.');
      submissionNote.textContent = 'Connection error.';
    }

    detailSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  backBtn.addEventListener('click', function () {
    detailSection.style.display = 'none';
    coursesSection.style.display = 'block';
    coursesSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  checkBtn.addEventListener('click', function () { refreshAssessments(); });
  regInput.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); refreshAssessments(); }
  });

  async function loadCourses() {
    try {
      var res = await eastcSupabase.from('courses').select('id, name, code').order('name');
      if (res.error) throw res.error;
      var list = buildCourseList(res.data || []);
      renderCourses(list);
      var dbCount = list.filter(function (c) { return c.fromDb; }).length;
      statusEl.textContent = 'Showing 15 course cards. ' + dbCount + ' matched real course records from the database.';
    } catch (err) {
      console.error(err);
      renderCourses(buildCourseList([]));
      statusEl.textContent = 'Could not load courses from database. Showing course catalog. Check Supabase connection.';
    }
  }

  loadCourses();
})();

