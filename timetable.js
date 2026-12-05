// EASTC Timetable - loads real records from Supabase
(function () {
  var courseGrid = document.getElementById('timetableCourseGrid');
  var statusEl = document.getElementById('timetableStatus');
  var detailSection = document.getElementById('timetableDetail');
  var coursesSection = document.getElementById('timetableCourses');
  var titleEl = document.getElementById('timetableCourseTitle');
  var metaEl = document.getElementById('timetableCourseMeta');
  var bodyEl = document.getElementById('timetableBody');
  var backBtn = document.getElementById('backToTimetableCourses');

  // Catalog ensures exactly 15 course cards are displayed. Real DB records are used when available.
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

  var DAY_ORDER = { Monday: 1, Tuesday: 2, Wednesday: 3, Thursday: 4, Friday: 5, Saturday: 6, Sunday: 7 };

  function esc(text) {
    return String(text == null ? '' : text);
  }

  function normalizeCode(code) {
    return String(code || '').trim().toUpperCase();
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
      btn.textContent = 'View Timetable';
      btn.addEventListener('click', function () { openTimetable(course); });

      card.appendChild(h3);
      card.appendChild(p);
      card.appendChild(btn);
      courseGrid.appendChild(card);
    });
  }

  function showTableMessage(message) {
    bodyEl.innerHTML = '';
    var tr = document.createElement('tr');
    var td = document.createElement('td');
    td.colSpan = 4;
    td.className = 'empty-cell';
    td.textContent = message;
    tr.appendChild(td);
    bodyEl.appendChild(tr);
  }

  function renderTimetable(entries) {
    bodyEl.innerHTML = '';
    if (!entries || entries.length === 0) {
      showTableMessage('No timetable entries found for this course yet.');
      return;
    }

    entries.sort(function (a, b) {
      var da = DAY_ORDER[a.day_of_week] || 99;
      var db = DAY_ORDER[b.day_of_week] || 99;
      if (da !== db) return da - db;
      return esc(a.start_time).localeCompare(esc(b.start_time));
    });

    entries.forEach(function (entry) {
      var tr = document.createElement('tr');

      var day = document.createElement('td');
      day.textContent = entry.day_of_week || '-';
      day.setAttribute('data-label', 'Day');

      var time = document.createElement('td');
      time.textContent = (entry.start_time || '-') + ' - ' + (entry.end_time || '-');
      time.setAttribute('data-label', 'Time');

      var venue = document.createElement('td');
      venue.textContent = entry.venue || '-';
      venue.setAttribute('data-label', 'Venue');

      var lecturer = document.createElement('td');
      lecturer.textContent = entry.lecturer_name || '-';
      lecturer.setAttribute('data-label', 'Lecturer');

      tr.append(day, time, venue, lecturer);
      bodyEl.appendChild(tr);
    });
  }

  async function openTimetable(course) {
    coursesSection.style.display = 'none';
    detailSection.style.display = 'block';
    titleEl.textContent = course.name + ' Timetable';
    metaEl.textContent = 'Course code: ' + course.code;
    showTableMessage('Loading timetable...');

    try {
      var query = eastcSupabase
        .from('timetable_entries')
        .select('day_of_week, start_time, end_time, venue, lecturer_name, course_id')
        .order('start_time', { ascending: true });

      if (course.id) {
        query = query.eq('course_id', course.id);
      } else {
        // No DB course id; try to find by matching course code through courses table relation is not possible.
        // Show helpful message.
        showTableMessage('This course is not yet linked to a database record. Run database-setup.sql to add it, then timetable entries can be shown.');
        return;
      }

      var res = await query;
      if (res.error) {
        console.error(res.error);
        if (/relation .* does not exist|Could not find the table/i.test(res.error.message || '')) {
          showTableMessage('Timetable table not found. Run database-setup.sql in Supabase SQL Editor to create timetable_entries.');
        } else {
          showTableMessage('Could not load timetable: ' + res.error.message);
        }
        return;
      }

      renderTimetable(res.data || []);
    } catch (err) {
      console.error(err);
      showTableMessage('Could not load timetable. Please check your connection and try again.');
    }

    detailSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  backBtn.addEventListener('click', function () {
    detailSection.style.display = 'none';
    coursesSection.style.display = 'block';
    coursesSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  async function loadCourses() {
    try {
      var res = await eastcSupabase
        .from('courses')
        .select('id, name, code')
        .order('name');

      if (res.error) throw res.error;
      var list = buildCourseList(res.data || []);
      renderCourses(list);
      var dbCount = list.filter(function (c) { return c.fromDb; }).length;
      statusEl.textContent = 'Showing 15 course cards. ' + dbCount + ' matched real course records from the database.';
    } catch (err) {
      console.error(err);
      // Fallback: show catalog cards so the page still works, but indicate DB issue.
      renderCourses(buildCourseList([]));
      statusEl.textContent = 'Could not load courses from database. Showing course catalog. Check Supabase connection.';
    }
  }

  loadCourses();
})();

