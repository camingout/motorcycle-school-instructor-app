export type ArticleSection = {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  steps?: string[];
  note?: string;
};

export type KnowledgeArticle = {
  slug: string;
  title: string;
  h1: string;
  description: string;
  category: string;
  intro: string;
  sections: ArticleSection[];
  related: { href: string; label: string }[];
};

const articles: Record<"uk" | "en", KnowledgeArticle[]> = {
  uk: [
    {
      slug: "baza-uchniv-motoshkoly",
      title: "База учнів мотошколи - керування картками",
      h1: "Як керувати базою учнів у MotoInstructor",
      description: "Як знаходити, додавати й редагувати картки учнів у вебкабінеті MotoInstructor, працювати зі спільною базою та переглядати навчальну інформацію.",
      category: "Учні та клієнти",
      intro: "У вебкабінеті MotoInstructor учні зберігаються у спільній базі мотошколи. Адміністратори та інструктори працюють з єдиними картками, а не створюють окремі записи для кожної філії. У картці можна зберігати контактні дані, переглядати призначені курси, прогрес навчання та останні заняття.",
      sections: [
        { heading: "Як відкрити список учнів", steps: ["Увійдіть у вебкабінет MotoInstructor.", "Перейдіть до розділу «Учні».", "Відкриється список учнів активної організації."] , paragraphs:["Над списком відображається загальна кількість учнів у базі."] , note:"Учні належать усій організації, а не окремій філії. Один учень може мати заняття в різних філіях без створення кількох карток." },
        { heading: "Як знайти учня", paragraphs:["Скористайтеся полем пошуку над списком. Введіть ім'я або частину контактних даних. Пошук виконується за такими полями:"], bullets:["Ім'я та прізвище.","Номер телефону.","Email.","Telegram."], note:"Якщо збігів немає, перевірте написання або спробуйте пошук за іншим контактним полем." },
        { heading: "Як додати нового учня", steps:["Натисніть «Додати учня».","Введіть ім'я та прізвище.","За потреби додайте телефон.","Вкажіть Telegram, якщо учень ним користується.","Додайте email за наявності.","Натисніть «Додати учня»."], paragraphs:["Ім'я та прізвище обов'язкові. Контактні поля можна залишити порожніми."] },
        { heading: "Як вказати номер телефону", paragraphs:["У полі телефону спочатку виберіть країну, а потім введіть номер. MotoInstructor формує номер із міжнародним кодом вибраної країни, щоб контактні дані зберігалися в узгодженому форматі."] },
        { heading: "Як додати Telegram", paragraphs:["Укажіть Telegram-нікнейм, наприклад @username, або посилання на профіль формату t.me/username. Під час збереження система нормалізує коректний нікнейм."] },
        { heading: "Як редагувати картку учня", steps:["Знайдіть потрібного учня та натисніть «Редагувати».","Змініть ім'я та прізвище, телефон, Telegram або email.","Натисніть «Зберегти». Щоб відмовитися від змін, натисніть «Скасувати»."], paragraphs:["Можливість редагування залежить від ролі та авторства картки:"], bullets:["Власник і адміністратор мотошколи можуть редагувати картки всіх учнів організації.","Інструктор може редагувати картки, створені ним.","Інші інструктори можуть переглядати спільні картки, але не змінювати їх."], note:"Обмеження перевіряються сервером, а не лише інтерфейсом сторінки." },
        { heading: "Що відображається в картці учня", paragraphs:["Картка може містити контактні дані, назву останньої мотошколи, де учень мав заняття, активні курси та їхній прогрес, кількість оплачених занять, історію закритих курсів, інформацію про разові заняття й останні заняття зі статусами."], note:"Картка допомагає швидко оцінити поточний стан навчання. Вона не є необмеженим журналом усіх занять: деталі історії та прогресу розглядаються в окремих інструкціях." },
        { heading: "Як оновити список", paragraphs:["Щоб повторно завантажити дані з сервера, натисніть «Оновити» біля заголовка списку. MotoInstructor завантажить актуальні картки, прогрес курсів, навчальний каталог та список інструкторів."] },
        { heading: "Важливо про спільну базу учнів", bullets:["Не потрібно створювати окрему картку для кожної філії.","Історія занять і навчальний прогрес доступні в межах організації.","Доступ до редагування контактів залежить від ролі та авторства картки."], paragraphs:["Картки різних організацій залишаються незалежними, навіть якщо в них збігаються імена або контактні дані."] }
      ],
      related:[{href:"/knowledge/uchni-android",label:"Довідник учнів в Android-застосунку"}]
    },
    {
      slug: "uchni-android",
      title: "Довідник учнів Android - контакти та картки",
      h1: "Як керувати учнями в Android-застосунку MotoInstructor",
      description: "Як додавати, редагувати й видаляти картки учнів в Android-застосунку MotoInstructor, зберігати контакти та зв'язуватися з учнями.",
      category: "Учні та клієнти",
      intro: "В Android-застосунку MotoInstructor є особистий довідник учнів. У ньому можна зберігати імена та контактні дані, знаходити потрібного учня, телефонувати й переходити до спілкування через месенджери. Довідник працює локально на пристрої та не є автоматичною копією учнівської бази вебкабінету.",
      sections:[
        {heading:"Як відкрити список учнів",steps:["Відкрийте головне меню застосунку.","Перейдіть до розділу «Учні»."],paragraphs:["У списку відображаються учні, збережені в особистому довіднику Android."]},
        {heading:"Як додати учня",steps:["Відкрийте розділ «Учні».","Натисніть кнопку додавання учня.","Введіть ім'я та прізвище.","За потреби вкажіть номер телефону й Telegram-нікнейм.","Збережіть картку."],paragraphs:["Ім'я обов'язкове. Телефон і Telegram можна додати пізніше.","Застосунок перевіряє, чи немає в довіднику іншого учня з таким самим ім'ям. Це допомагає уникати очевидних дублікатів."]},
        {heading:"Як вказати телефон",paragraphs:["Під час введення номера виберіть країну та її міжнародний телефонний код. Після цього введіть номер - застосунок форматує його відповідно до вибраного коду. Це зручно, якщо ви працюєте з учнями з різних країн."]},
        {heading:"Як додати Telegram",paragraphs:["У полі Telegram введіть нікнейм безпосередньо або з символом @. Допустимий формат: від 5 до 32 символів, латинські літери, цифри та підкреслення."]},
        {heading:"Як редагувати картку учня",steps:["Знайдіть учня у списку.","Відкрийте його картку для редагування.","Змініть ім'я, телефон або Telegram.","Збережіть зміни."],paragraphs:["Після зміни імені застосунок також оновлює ім'я учня у відповідних локальних записах занять."]},
        {heading:"Як видалити учня з довідника",paragraphs:["Скористайтеся дією видалення та підтвердьте її, коли застосунок попросить це зробити.","Видалення прибирає учня лише з довідника. Заняття та історія, пов'язані з ним, залишаються без змін. Тому видалення картки не означає видалення навчальної історії."]},
        {heading:"Як зв'язатися з учнем",bullets:["Телефон - відкрити застосунок для дзвінків.","Viber - відкрити чат із номером учня.","Telegram - перейти до профілю за нікнеймом або спробувати знайти контакт за номером телефону."],paragraphs:["Для цих дій на пристрої мають бути доступні відповідні застосунки."]},
        {heading:"Як вибрати учня під час створення заняття",paragraphs:["Під час створення особистого заняття виберіть учня з довідника. Застосунок підставить його ім'я та доступний номер телефону у форму, тож не доведеться вводити контактні дані повторно."]},
        {heading:"Важливо про зберігання та синхронізацію",paragraphs:["Android-довідник учнів зберігається локально на пристрої. Автоматичної синхронізації карток між Android і веббазою мотошколи наразі немає."],bullets:["Учні, створені у вебкабінеті, не з'являються автоматично в особистому Android-довіднику.","Учні, створені в Android, не додаються автоматично до спільної бази вебкабінету.","Зміни контактних даних в одному середовищі не оновлюють автоматично картку в іншому."] ,note:"Якщо ви працюєте з підключеною мотошколою, враховуйте цю відмінність і не створюйте дублікати без потреби."}
      ],
      related:[{href:"/knowledge/baza-uchniv-motoshkoly",label:"Спільна база учнів у вебкабінеті"}]
    }
  ],
  en: [
    {
      slug:"motorcycle-school-students",
      title:"Motorcycle School Student Directory - Managing Profiles",
      h1:"How to Manage Students in MotoInstructor",
      description:"Learn how to find, add and edit student profiles in the MotoInstructor web dashboard, use the shared directory and review learning information.",
      category:"Students and Clients",
      intro:"The MotoInstructor web dashboard provides a shared student directory for your motorcycle school. Owners, administrators and instructors work with the same student records instead of creating separate profiles for each branch. A profile can contain contact details, assigned courses, learning progress and recent lesson information.",
      sections:[
        {heading:"Opening the student directory",steps:["Sign in to the MotoInstructor web dashboard.","Navigate to Students.","The directory for your active organisation will open."],paragraphs:["The total number of students is displayed above the list."],note:"Students belong to the organisation, not to an individual branch. The same student can have lessons at different branches without requiring duplicate profiles."},
        {heading:"Finding a student",paragraphs:["Use the search field above the directory. Enter a name or part of the student's contact information. The search checks:"],bullets:["Full name.","Phone number.","Email address.","Telegram username."],note:"If no matching student is found, check the spelling or try another contact field."},
        {heading:"Adding a new student",steps:["Click Add Student.","Enter the student's full name.","Add a phone number if available.","Enter a Telegram username if the student uses Telegram.","Add an email address if available.","Click Add Student."],paragraphs:["The student's name is required. Contact fields can be left blank."]},
        {heading:"Entering a phone number",paragraphs:["First, select the country in the phone field. Then enter the phone number. MotoInstructor formats it with the selected country's international calling code to keep contact information consistent."]},
        {heading:"Adding Telegram details",paragraphs:["You can enter a Telegram username, such as @username, or a profile link in the t.me/username format. The system normalises a valid username when saving the profile."]},
        {heading:"Editing a student profile",steps:["Find the student and click Edit.","Update the full name, phone number, Telegram username or email address.","Click Save to apply your changes. Click Cancel to discard them."],paragraphs:["Editing permissions depend on the user's role and who created the profile:"],bullets:["Organisation owners and administrators can edit all student profiles.","Instructors can edit profiles they created.","Other instructors can view shared profiles but cannot edit them."],note:"These permissions are enforced by the server, not just by the page interface."},
        {heading:"What a student profile contains",paragraphs:["A profile can include contact details, the name of the most recent motorcycle school branch where the student had a lesson, active courses and their progress, the number of paid lessons, closed course history, standalone lesson information, and recent lessons with their statuses."],note:"A profile provides a quick overview of current learning activity. It is not an unlimited log of every lesson; detailed history and course progress are covered in separate guides."},
        {heading:"Refreshing the directory",paragraphs:["To reload the latest information from the server, click Refresh next to the student directory heading. MotoInstructor reloads student profiles, course progress, the learning catalogue and the instructor list."]},
        {heading:"Important information about the shared directory",bullets:["You do not need to create a separate profile for each branch.","Lesson history and learning progress are available within the organisation.","Editing contact details depends on the user's role and profile ownership."],paragraphs:["Student records belonging to different organisations remain separate, even if their names or contact details match."]}
      ],
      related:[{href:"/en/knowledge/android-student-directory",label:"Student directory in the Android app"}]
    },
    {
      slug:"android-student-directory",
      title:"Android Student Directory - Contacts and Profiles",
      h1:"How to Manage Students in the MotoInstructor Android App",
      description:"Learn how to add, edit and remove student profiles in the MotoInstructor Android app, save contact details and contact your students.",
      category:"Students and Clients",
      intro:"The MotoInstructor Android app includes a personal student directory. You can store names and contact details, find students quickly, make phone calls and open messaging apps. The directory works locally on your device and is not an automatically synchronised copy of your motorcycle school's web dashboard directory.",
      sections:[
        {heading:"Opening the student list",steps:["Open the app's main menu.","Navigate to Students."],paragraphs:["The list displays students saved in your personal Android directory."]},
        {heading:"Adding a student",steps:["Open Students.","Tap the add-student button.","Enter the student's full name.","Add a phone number and Telegram username if available.","Save the profile."],paragraphs:["The student's name is required. Phone and Telegram details can be added later.","The app checks whether another student with the same name already exists in the directory. This helps prevent obvious duplicate entries."]},
        {heading:"Entering a phone number",paragraphs:["Select the country and its international calling code, then enter the phone number. The app formats it according to the selected code. This is useful when working with students from different countries."]},
        {heading:"Adding Telegram details",paragraphs:["Enter the Telegram username with or without the @ symbol. The accepted format is 5 to 32 characters using Latin letters, numbers and underscores."]},
        {heading:"Editing a student profile",steps:["Find the student in the list.","Open the profile editor.","Update the name, phone number or Telegram username.","Save your changes."],paragraphs:["When you change a student's name, the app also updates the name in the corresponding local lesson records."]},
        {heading:"Removing a student from the directory",paragraphs:["Use the delete action and confirm when the app asks you to do so.","Deleting a student removes the profile from the directory only. Existing lessons and their history remain unchanged. Deleting a profile does not delete the student's learning history."]},
        {heading:"Contacting a student",bullets:["Phone - open the device's calling app.","Viber - open a chat using the student's phone number.","Telegram - open the profile using the username or try to find the contact by phone number."],paragraphs:["The relevant apps must be available on your device for these actions to work."]},
        {heading:"Selecting a student when creating a lesson",paragraphs:["When creating a personal lesson, select a student from the directory. The app fills in the student's name and available phone number, so you do not need to enter the same contact details again."]},
        {heading:"Important information about storage and synchronisation",paragraphs:["The Android student directory is stored locally on your device. Student profiles are not currently synchronised automatically between Android and the motorcycle school's web directory."],bullets:["Students created in the web dashboard do not automatically appear in the personal Android directory.","Students created in Android are not automatically added to the shared web directory.","Changes made to contact details in one environment do not automatically update the profile in the other."],note:"If you work with a connected motorcycle school, keep this distinction in mind to avoid unnecessary duplicate profiles."}
      ],
      related:[{href:"/en/knowledge/motorcycle-school-students",label:"Shared student directory in the web dashboard"}]
    }
  ]
};

export function getArticles(locale: "uk" | "en") {
  return articles[locale];
}

export function getArticle(locale: "uk" | "en", slug: string) {
  return articles[locale].find((article) => article.slug === slug);
}

export function getArticlePairs() {
  return [
    { uk: "/knowledge/baza-uchniv-motoshkoly", en: "/en/knowledge/motorcycle-school-students" },
    { uk: "/knowledge/uchni-android", en: "/en/knowledge/android-student-directory" }
  ];
}
