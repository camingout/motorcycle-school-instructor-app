export type ArticleSection = {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  steps?: string[];
  note?: string;
  image?: "schedule" | "month-calendar" | "lesson-statuses" | "students-list" | "student-form" | "student-profile" | "android-students-list" | "android-student-form" | "android-student-contact" | "lesson-add" | "lesson-student" | "lesson-school" | "lesson-time" | "lesson-type" | "lesson-finance";
  imageAlt?: string;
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
        { heading: "Як відкрити список учнів", image: "students-list", imageAlt: "Список учнів спільної бази мотошколи", steps: ["Увійдіть у вебкабінет MotoInstructor.", "Перейдіть до розділу «Учні».", "Відкриється список учнів активної організації."] , paragraphs:["Над списком відображається загальна кількість учнів у базі."] , note:"Учні належать усій організації, а не окремій філії. Один учень може мати заняття в різних філіях без створення кількох карток." },
        { heading: "Як знайти учня", paragraphs:["Скористайтеся полем пошуку над списком. Введіть ім'я або частину контактних даних. Пошук виконується за такими полями:"], bullets:["Ім'я та прізвище.","Номер телефону.","Email.","Telegram."], note:"Якщо збігів немає, перевірте написання або спробуйте пошук за іншим контактним полем." },
        { heading: "Як додати нового учня", image: "student-form", imageAlt: "Форма додавання учня з контактними полями", steps:["Натисніть «Додати учня».","Введіть ім'я та прізвище.","За потреби додайте телефон.","Вкажіть Telegram, якщо учень ним користується.","Додайте email за наявності.","Натисніть «Додати учня»."], paragraphs:["Ім'я та прізвище обов'язкові. Контактні поля можна залишити порожніми."] },
        { heading: "Як вказати номер телефону", paragraphs:["У полі телефону спочатку виберіть країну, а потім введіть номер. MotoInstructor формує номер із міжнародним кодом вибраної країни, щоб контактні дані зберігалися в узгодженому форматі."] },
        { heading: "Як додати Telegram", paragraphs:["Укажіть Telegram-нікнейм, наприклад @username, або посилання на профіль формату t.me/username. Під час збереження система нормалізує коректний нікнейм."] },
        { heading: "Як редагувати картку учня", steps:["Знайдіть потрібного учня та натисніть «Редагувати».","Змініть ім'я та прізвище, телефон, Telegram або email.","Натисніть «Зберегти». Щоб відмовитися від змін, натисніть «Скасувати»."], paragraphs:["Можливість редагування залежить від ролі та авторства картки:"], bullets:["Власник і адміністратор мотошколи можуть редагувати картки всіх учнів організації.","Інструктор може редагувати картки, створені ним.","Інші інструктори можуть переглядати спільні картки, але не змінювати їх."], note:"Обмеження перевіряються сервером, а не лише інтерфейсом сторінки." },
        { heading: "Що відображається в картці учня", image: "student-profile", imageAlt: "Картка учня з курсами, прогресом та останніми заняттями", paragraphs:["Картка може містити контактні дані, назву останньої мотошколи, де учень мав заняття, активні курси та їхній прогрес, кількість оплачених занять, історію закритих курсів, інформацію про разові заняття й останні заняття зі статусами."], note:"Картка допомагає швидко оцінити поточний стан навчання. Вона не є необмеженим журналом усіх занять: деталі історії та прогресу розглядаються в окремих інструкціях." },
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
        {heading:"Як відкрити список учнів",image:"android-students-list",imageAlt:"Особистий довідник учнів в Android-застосунку",steps:["Відкрийте головне меню застосунку.","Перейдіть до розділу «Учні»."],paragraphs:["У списку відображаються учні, збережені в особистому довіднику Android."]},
        {heading:"Як додати учня",image:"android-student-form",imageAlt:"Форма створення картки учня в Android-застосунку",steps:["Відкрийте розділ «Учні».","Натисніть кнопку додавання учня.","Введіть ім'я та прізвище.","За потреби вкажіть номер телефону й Telegram-нікнейм.","Збережіть картку."],paragraphs:["Ім'я обов'язкове. Телефон і Telegram можна додати пізніше.","Застосунок перевіряє, чи немає в довіднику іншого учня з таким самим ім'ям. Це допомагає уникати очевидних дублікатів."]},
        {heading:"Як вказати телефон",paragraphs:["Під час введення номера виберіть країну та її міжнародний телефонний код. Після цього введіть номер - застосунок форматує його відповідно до вибраного коду. Це зручно, якщо ви працюєте з учнями з різних країн."]},
        {heading:"Як додати Telegram",paragraphs:["У полі Telegram введіть нікнейм безпосередньо або з символом @. Допустимий формат: від 5 до 32 символів, латинські літери, цифри та підкреслення."]},
        {heading:"Як редагувати картку учня",steps:["Знайдіть учня у списку.","Відкрийте його картку для редагування.","Змініть ім'я, телефон або Telegram.","Збережіть зміни."],paragraphs:["Після зміни імені застосунок також оновлює ім'я учня у відповідних локальних записах занять."]},
        {heading:"Як видалити учня з довідника",paragraphs:["Скористайтеся дією видалення та підтвердьте її, коли застосунок попросить це зробити.","Видалення прибирає учня лише з довідника. Заняття та історія, пов'язані з ним, залишаються без змін. Тому видалення картки не означає видалення навчальної історії."]},
        {heading:"Як зв'язатися з учнем",image:"android-student-contact",imageAlt:"Контактна картка учня з діями дзвінка та месенджерів",bullets:["Телефон - відкрити застосунок для дзвінків.","Viber - відкрити чат із номером учня.","Telegram - перейти до профілю за нікнеймом або спробувати знайти контакт за номером телефону."],paragraphs:["Для цих дій на пристрої мають бути доступні відповідні застосунки."]},
        {heading:"Як вибрати учня під час створення заняття",paragraphs:["Під час створення особистого заняття виберіть учня з довідника. Застосунок підставить його ім'я та доступний номер телефону у форму, тож не доведеться вводити контактні дані повторно."]},
        {heading:"Важливо про зберігання та синхронізацію",paragraphs:["Android-довідник учнів зберігається локально на пристрої. Автоматичної синхронізації карток між Android і веббазою мотошколи наразі немає."],bullets:["Учні, створені у вебкабінеті, не з'являються автоматично в особистому Android-довіднику.","Учні, створені в Android, не додаються автоматично до спільної бази вебкабінету.","Зміни контактних даних в одному середовищі не оновлюють автоматично картку в іншому."] ,note:"Якщо ви працюєте з підключеною мотошколою, враховуйте цю відмінність і не створюйте дублікати без потреби."}
      ],
      related:[{href:"/knowledge/baza-uchniv-motoshkoly",label:"Спільна база учнів у вебкабінеті"}]
    },
    {
      slug: "kalendar-zaniat",
      title: "Календар занять - як переглядати розклад",
      h1: "Як користуватися календарем занять",
      description: "Як переглядати денний розклад MotoInstructor на Android, переходити між датами, читати картки занять і планувати робочий день.",
      category: "Управління заняттями",
      intro: "Календар Android-застосунку MotoInstructor допомагає планувати робочий день, переглядати заплановані заняття та контролювати завантаженість. У цій інструкції описано саме мобільний календар: як відкрити потрібну дату, переглянути картки занять і розрізняти особисті заняття та заняття приєднаної мотошколи.",
      sections: [
        { heading: "Перегляд розкладу на день", image: "schedule", imageAlt: "Екран денного розкладу MotoInstructor", paragraphs: ["На екрані розкладу відображається календар обраного дня з часовою сіткою та картками занять. Картка може містити час початку й тривалість, ім'я учня, тип заняття та додаткову інформацію, якщо її вказано."], steps: ["Відкрийте розділ розкладу.", "Використовуйте стрілки біля дати, щоб перейти на попередній або наступний день.", "Натисніть «Сьогодні», щоб повернутися до поточної дати."] },
        { heading: "Вибір дати в календарі", image: "month-calendar", imageAlt: "Місячний календар із позначеними днями занять", paragraphs: ["Не обов'язково переходити між днями по черзі. Місячний календар також допомагає побачити дні, для яких є особисті заняття або заняття приєднаної мотошколи."], steps: ["Натисніть на поточну дату у верхній частині календаря.", "У вікні вибору дати перейдіть стрілками до потрібного місяця.", "Виберіть потрібний день - календар відкриє розклад цієї дати."] },
        { heading: "Як читати картки занять", image: "lesson-statuses", imageAlt: "Приклади карток занять із різними статусами та станами оплати", paragraphs: ["Кожна картка відображається у часовій сітці відповідно до часу початку та тривалості заняття. Кольорові позначки допомагають розрізняти стан заняття та інформацію про оплату. У застосунку передбачені такі комбінації та стани:", "Щоб переглянути деталі заняття, натисніть на його картку."], bullets: ["Заплановано й оплачено.", "Заплановано, не оплачено.", "Проведено й оплачено.", "Проведено, не оплачено.", "Скасовано.", "Не відбулося.", "Потребує підтвердження."] },
        { heading: "Особисті заняття та заняття мотошколи", paragraphs: ["Якщо інструктор користується MotoInstructor самостійно, він може вести власний розклад і створювати особисті заняття. Якщо інструктор приєднаний до мотошколи, у календарі також можуть відображатися призначені йому заняття школи. Для таких занять діють окремі правила керування та доступу.", "Нові заняття для підключеної мотошколи створює адміністратор через вебкабінет. Інструктор може переглядати призначені йому заняття та виконувати дозволені для його ролі дії."] },
        { heading: "Планування робочого дня", paragraphs: ["Регулярно переглядайте календар, щоб бачити зайняті проміжки часу, знаходити вільний час для нових занять, контролювати кількість запланованих уроків і уникати накладок у розкладі."] },
        { heading: "Календар у вебкабінеті", paragraphs: ["Ця інструкція описує календар Android-застосунку. Вебкабінет MotoInstructor має окреме подання розкладу та завантаженості, тому його інтерфейс і керування датами можуть відрізнятися."] }
      ],
      related: []
    },
    {
      "slug": "stvorennia-zaniattia",
      "title": "Як створити заняття в MotoInstructor",
      "h1": "Створення заняття в MotoInstructor",
      "description": "Як створювати особисті заняття в Android-застосунку та заняття для учнів мотошколи у вебкабінеті MotoInstructor.",
      "category": "Управління заняттями",
      "intro": "У MotoInstructor можна створювати особисті заняття в Android-застосунку, а заняття для учнів приєднаної мотошколи - у вебкабінеті. Нижче описано обидва сценарії окремо: мобільна форма призначена для особистого розкладу та локальних мотошкіл, а вебформа дає змогу працювати зі спільною базою учнів, призначати інструктора й навчальну програму.",
      "sections": [
        {
          "heading": "Як відкрити форму нового заняття",
          "image": "lesson-add",
          "imageAlt": "Головний екран MotoInstructor Android із кнопкою додавання заняття",
          "paragraphs": [
            "На головному екрані натисніть зелену кнопку з плюсом або скористайтеся дією «Додати заняття»."
          ],
          "steps": [
            "Відкрийте головний екран або розділ розкладу.",
            "Натисніть кнопку «Додати заняття».",
            "Переконайтеся, що у формі вибрано потрібну дату. За допомогою стрілок біля дати її можна змінити."
          ]
        },
        {
          "heading": "Інформація про учня",
          "image": "lesson-student",
          "imageAlt": "Поля імені та телефону учня у формі нового заняття",
          "paragraphs": [
            "У полі учня введіть ім'я та прізвище. Якщо учень уже є у вашому особистому списку, застосунок може показати відповідний запис. Виберіть його, щоб підставити збережені контактні дані."
          ],
          "bullets": [
            "За потреби перевірте або введіть номер телефону учня.",
            "Для номера спочатку виберіть країну та міжнародний код, а потім введіть номер."
          ],
          "note": "Особистий список учнів Android зберігається на пристрої та не синхронізується автоматично зі спільною базою вебкабінету."
        },
        {
          "heading": "Вибір мотошколи",
          "image": "lesson-school",
          "imageAlt": "Вибір особистої мотошколи або локальної мотошколи у формі заняття",
          "paragraphs": [
            "У полі «Мотошкола» можна залишити заняття без прив'язки до школи або вибрати доступну локальну мотошколу."
          ],
          "bullets": [
            "Локальні мотошколи створені в особистому робочому просторі та доступні для створення особистих занять.",
            "Приєднані мотошколи можуть відображатися в інших частинах застосунку, але створювати для них нові заняття через Android не можна."
          ],
          "note": "Нові заняття приєднаної мотошколи створює адміністратор через вебкабінет. Інструктор переглядає призначені йому заняття та виконує дозволені його роллю дії."
        },
        {
          "heading": "Дата, час і тривалість",
          "image": "lesson-time",
          "imageAlt": "Вибір дати, часу початку та тривалості заняття з підказками вільного часу",
          "paragraphs": [
            "Виберіть час початку за допомогою контролів годин і хвилин та вкажіть тривалість у хвилинах. Доступний крок вибору хвилин може залежати від налаштувань інструктора або мотошколи."
          ],
          "note": "Якщо вибраний час перетинається з іншим заняттям, застосунок покаже попередження та найближчі вільні початки, якщо вони є. Можна вибрати запропонований час або змінити його вручну."
        },
        {
          "heading": "Тип заняття та курс",
          "image": "lesson-type",
          "imageAlt": "Вибір типу заняття та кількості вже оплачених занять курсу",
          "paragraphs": [
            "Виберіть потрібний тип заняття зі списку. Якщо потрібного варіанта немає, спочатку додайте його в налаштуваннях довідників."
          ],
          "note": "Типи, якими керує приєднана мотошкола, змінює адміністратор у вебверсії. Якщо вибрано новий курс, застосунок може запропонувати вказати кількість уже оплачених занять. Вводьте фактично оплачену кількість."
        },
        {
          "heading": "Вартість, оплата та коментар",
          "image": "lesson-finance",
          "imageAlt": "Поля вартості заняття, оренди майданчика, отриманої оплати та коментаря",
          "paragraphs": [
            "За потреби заповніть фінансові поля та додайте коментар."
          ],
          "bullets": [
            "Вартість заняття.",
            "Витрати на оренду майданчика.",
            "Позначка про отримання оплати.",
            "Фактично отримана сума.",
            "Коментар із додатковою інформацією."
          ],
          "note": "Якщо оплата ще не надійшла, не позначайте її як отриману. У фінансовій аналітиці як дохід враховується фактично отримана сума."
        },
        {
          "heading": "Збереження заняття",
          "paragraphs": [
            "Перед збереженням перевірте учня, мотошколу, дату, час, тривалість, тип заняття та фінансові дані."
          ],
          "steps": [
            "Натисніть «Зберегти заняття».",
            "Після успішного збереження нове заняття з'явиться в календарі вибраної дати."
          ]
        },
        {
          "heading": "Особливості роботи з приєднаною мотошколою",
          "paragraphs": [
            "Якщо ваш обліковий запис має роль інструктора у приєднаній мотошколі, нові шкільні заняття створює адміністратор через вебкабінет. Призначені вам заняття відображаються в робочому календарі, а доступні дії залежать від ваших прав."
          ]
        }
,        {
          "heading": "Створення заняття у вебкабінеті",
          "paragraphs": [
            "Вебверсія MotoInstructor дає змогу створювати заняття для учнів мотошколи, призначати інструктора та вибирати навчальну програму. Ця форма використовується для занять приєднаної мотошколи й відрізняється від форми особистих занять в Android-застосунку."
          ]
        },
        {
          "heading": "Вибір інструктора",
          "paragraphs": [
            "У блоці «Учасники та програма» виберіть інструктора, який проводитиме заняття.",
            "Якщо ви працюєте під обліковим записом інструктора, поле може відображати поточного інструктора без можливості вибору іншої особи. Наявність списку залежить від ваших прав доступу."
          ]
        },
        {
          "heading": "Вибір учня",
          "paragraphs": [
            "У полі «Учень» виберіть потрібного учня зі списку.",
            "Якщо учня ще немає в системі:",
            "1. Натисніть «+ Учень».\n2. Введіть ім'я та прізвище.\n3. За потреби додайте телефон, Telegram та email.\n4. Натисніть «Зберегти учня».",
            "Новий учень з'явиться у списку, а його запис буде автоматично вибрано для заняття."
          ]
        },
        {
          "heading": "Вибір школи або філії",
          "paragraphs": [
            "Для власника чи адміністратора школа або філія визначається активним контекстом календаря.",
            "Якщо інструктор переглядає всі призначені йому школи одночасно, у формі додатково з'являється поле «Школа заняття». Виберіть у ньому конкретну школу або філію.",
            "Вибрана школа визначає, до якої частини організації буде належати нове заняття."
          ]
        },
        {
          "heading": "Вибір навчальної програми",
          "paragraphs": [
            "У полі «Навчальна програма» доступні два варіанти:",
            "- **Разове заняття** - виберіть потрібний тип із довідника.\n- **Курс** - виберіть шаблон курсу з відповідною кількістю занять.",
            "Для разового заняття тривалість і вартість можуть автоматично заповнюватися значеннями з довідника.",
            "Якщо вибрано курс, він автоматично призначається учню та додається до його картки разом зі створеним заняттям."
          ]
        },
        {
          "heading": "Дата, час і тривалість",
          "paragraphs": [
            "У блоці «Час і тривалість» установіть дату та час початку заняття.",
            "Вибір часу враховує доступність інструктора, налаштовані часові інтервали та вже призначені заняття. Доступні години й хвилини відображаються у списках вибору.",
            "Задайте тривалість у хвилинах. Мінімальне значення - 15 хвилин, максимальне - 1440 хвилин, крок зміни - 15 хвилин.",
            "Поруч відображається кількість навчальних одиниць: одна одиниця дорівнює 60 хвилинам.",
            "Якщо для обраної дати немає вільного часу, система повідомить про це. Для минулих дат доступний ручний вибір часу без автоматичного підбору вільного інтервалу."
          ]
        },
        {
          "heading": "Вартість і примітка",
          "paragraphs": [
            "Для разового заняття можна вказати вартість за 60 хвилин. Система розрахує загальну вартість відповідно до тривалості заняття.",
            "Якщо заняття створюється в межах курсу, оплата враховується у вартості призначеної навчальної програми.",
            "У полі «Примітка» можна додати додаткову інформацію про заняття."
          ]
        },
        {
          "heading": "Збереження заняття у вебкабінеті",
          "paragraphs": [
            "Перевірте вибраного учня, інструктора, школу, програму, дату, час і тривалість.",
            "Натисніть «Додати заняття». Після успішного збереження заняття з'явиться в календарі.",
            "Якщо система виявить попередження щодо графіка, перевірте їх перед тим, як вважати розклад остаточно узгодженим."
          ]
        },
      ],
      "related": [
        {
          "href": "/knowledge/kalendar-zaniat",
          "label": "Календар занять у MotoInstructor"
        },
        {
          "href": "/knowledge/uchni-android",
          "label": "Особистий список учнів в Android"
        }
      ]
    },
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
        {heading:"Opening the student directory",image:"students-list",imageAlt:"Shared motorcycle school student directory",steps:["Sign in to the MotoInstructor web dashboard.","Navigate to Students.","The directory for your active organisation will open."],paragraphs:["The total number of students is displayed above the list."],note:"Students belong to the organisation, not to an individual branch. The same student can have lessons at different branches without requiring duplicate profiles."},
        {heading:"Finding a student",paragraphs:["Use the search field above the directory. Enter a name or part of the student's contact information. The search checks:"],bullets:["Full name.","Phone number.","Email address.","Telegram username."],note:"If no matching student is found, check the spelling or try another contact field."},
        {heading:"Adding a new student",image:"student-form",imageAlt:"Add student form with contact fields",steps:["Click Add Student.","Enter the student's full name.","Add a phone number if available.","Enter a Telegram username if the student uses Telegram.","Add an email address if available.","Click Add Student."],paragraphs:["The student's name is required. Contact fields can be left blank."]},
        {heading:"Entering a phone number",paragraphs:["First, select the country in the phone field. Then enter the phone number. MotoInstructor formats it with the selected country's international calling code to keep contact information consistent."]},
        {heading:"Adding Telegram details",paragraphs:["You can enter a Telegram username, such as @username, or a profile link in the t.me/username format. The system normalises a valid username when saving the profile."]},
        {heading:"Editing a student profile",steps:["Find the student and click Edit.","Update the full name, phone number, Telegram username or email address.","Click Save to apply your changes. Click Cancel to discard them."],paragraphs:["Editing permissions depend on the user's role and who created the profile:"],bullets:["Organisation owners and administrators can edit all student profiles.","Instructors can edit profiles they created.","Other instructors can view shared profiles but cannot edit them."],note:"These permissions are enforced by the server, not just by the page interface."},
        {heading:"What a student profile contains",image:"student-profile",imageAlt:"Student profile with courses, progress and recent lessons",paragraphs:["A profile can include contact details, the name of the most recent motorcycle school branch where the student had a lesson, active courses and their progress, the number of paid lessons, closed course history, standalone lesson information, and recent lessons with their statuses."],note:"A profile provides a quick overview of current learning activity. It is not an unlimited log of every lesson; detailed history and course progress are covered in separate guides."},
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
        {heading:"Opening the student list",image:"android-students-list",imageAlt:"Personal student directory in the MotoInstructor Android app",steps:["Open the app's main menu.","Navigate to Students."],paragraphs:["The list displays students saved in your personal Android directory."]},
        {heading:"Adding a student",image:"android-student-form",imageAlt:"Add student form in the MotoInstructor Android app",steps:["Open Students.","Tap the add-student button.","Enter the student's full name.","Add a phone number and Telegram username if available.","Save the profile."],paragraphs:["The student's name is required. Phone and Telegram details can be added later.","The app checks whether another student with the same name already exists in the directory. This helps prevent obvious duplicate entries."]},
        {heading:"Entering a phone number",paragraphs:["Select the country and its international calling code, then enter the phone number. The app formats it according to the selected code. This is useful when working with students from different countries."]},
        {heading:"Adding Telegram details",paragraphs:["Enter the Telegram username with or without the @ symbol. The accepted format is 5 to 32 characters using Latin letters, numbers and underscores."]},
        {heading:"Editing a student profile",steps:["Find the student in the list.","Open the profile editor.","Update the name, phone number or Telegram username.","Save your changes."],paragraphs:["When you change a student's name, the app also updates the name in the corresponding local lesson records."]},
        {heading:"Removing a student from the directory",paragraphs:["Use the delete action and confirm when the app asks you to do so.","Deleting a student removes the profile from the directory only. Existing lessons and their history remain unchanged. Deleting a profile does not delete the student's learning history."]},
        {heading:"Contacting a student",image:"android-student-contact",imageAlt:"Student contact card with call and messaging actions",bullets:["Phone - open the device's calling app.","Viber - open a chat using the student's phone number.","Telegram - open the profile using the username or try to find the contact by phone number."],paragraphs:["The relevant apps must be available on your device for these actions to work."]},
        {heading:"Selecting a student when creating a lesson",paragraphs:["When creating a personal lesson, select a student from the directory. The app fills in the student's name and available phone number, so you do not need to enter the same contact details again."]},
        {heading:"Important information about storage and synchronisation",paragraphs:["The Android student directory is stored locally on your device. Student profiles are not currently synchronised automatically between Android and the motorcycle school's web directory."],bullets:["Students created in the web dashboard do not automatically appear in the personal Android directory.","Students created in Android are not automatically added to the shared web directory.","Changes made to contact details in one environment do not automatically update the profile in the other."],note:"If you work with a connected motorcycle school, keep this distinction in mind to avoid unnecessary duplicate profiles."}
      ],
      related:[{href:"/en/knowledge/motorcycle-school-students",label:"Shared student directory in the web dashboard"}]
    },
    {
      slug: "driving-lesson-calendar",
      title: "Driving Lesson Calendar - How to View Your Schedule",
      h1: "How to Use the Driving Lesson Calendar",
      description: "Learn how to view your daily schedule in the MotoInstructor Android app, move between dates, read lesson cards and plan your working day.",
      category: "Lesson Management",
      intro: "The MotoInstructor Android calendar helps instructors plan their working day, review scheduled lessons and keep track of their availability. This guide covers the mobile calendar: opening a date, viewing lesson cards and understanding the difference between personal lessons and lessons assigned by a connected motorcycle school.",
      sections: [
        { heading: "Viewing your daily schedule", image: "schedule", imageAlt: "MotoInstructor daily schedule screen", paragraphs: ["The schedule screen displays the selected day with a time grid and lesson cards. A lesson card can show the start time and duration, the student's name, the lesson type and additional information, if provided."], steps: ["Open the Schedule section.", "Use the arrows next to the date to move to the previous or next day.", "Select Today to return to the current date."] },
        { heading: "Selecting a date", image: "month-calendar", imageAlt: "Monthly calendar with marked lesson dates", paragraphs: ["You do not have to move through dates one day at a time. The monthly calendar can also show markers for days that contain personal lessons or lessons assigned through a connected motorcycle school."], steps: ["Tap the date at the top of the calendar.", "Use the arrows in the date picker to navigate to the required month.", "Select the day you want to view. The calendar will display the schedule for that date."] },
        { heading: "Understanding lesson cards", image: "lesson-statuses", imageAlt: "Lesson cards showing different statuses and payment states", paragraphs: ["Each lesson card appears in the time grid according to its start time and duration. Colour indicators help distinguish lesson status and payment information. The app supports the following combinations and statuses:", "Tap a lesson card to view its details."], bullets: ["Scheduled and paid.", "Scheduled and unpaid.", "Completed and paid.", "Completed and unpaid.", "Cancelled.", "Did not take place.", "Requires confirmation."] },
        { heading: "Personal lessons and motorcycle school lessons", paragraphs: ["Instructors using MotoInstructor independently can manage their own schedules and create personal lessons. Instructors who are members of a motorcycle school may also see lessons assigned to them by the school. These lessons follow separate access and management rules.", "New lessons for a connected motorcycle school are created by an administrator through the web dashboard. Instructors can view their assigned lessons and perform the actions allowed by their role."] },
        { heading: "Planning your working day", paragraphs: ["Review your calendar regularly to see which time slots are occupied, find available time for new lessons, keep track of scheduled lessons and avoid scheduling conflicts."] },
        { heading: "Calendar in the web dashboard", paragraphs: ["This guide covers the Android app calendar. The MotoInstructor web dashboard has a separate schedule and availability view, so its interface and date controls may differ."] }
      ],
      related: []
    },
    {
      "slug": "create-driving-lesson",
      "title": "How to Create a Driving Lesson in MotoInstructor",
      "h1": "Creating a Driving Lesson",
      "description": "Learn how to create personal lessons in the Android app and schedule motorcycle school lessons in the MotoInstructor web dashboard.",
      "category": "Lesson Management",
      "intro": "MotoInstructor supports two separate lesson creation workflows. Use the Android app to add personal lessons to your own schedule and local motorcycle schools. Use the web dashboard to create lessons for a connected motorcycle school, work with its shared student directory, assign an instructor and select a training programme.",
      "sections": [
        {
          "heading": "Opening the new lesson form",
          "image": "lesson-add",
          "imageAlt": "MotoInstructor Android home screen with the add lesson button",
          "paragraphs": [
            "On the home screen, tap the green plus button or use the Add Lesson action."
          ],
          "steps": [
            "Open the home screen or Schedule section.",
            "Tap Add Lesson.",
            "Check that the required date is selected. Use the arrows next to the date to change it."
          ]
        },
        {
          "heading": "Entering student details",
          "image": "lesson-student",
          "imageAlt": "Student name and phone fields in the new lesson form",
          "paragraphs": [
            "Enter the student's first and last name in the Student field. If the student is already in your personal directory, the app may show a matching record. Select it to fill in the saved contact details."
          ],
          "bullets": [
            "Review or enter the student's phone number if needed.",
            "Select the country and its international calling code before entering the number."
          ],
          "note": "The personal Android student directory is stored on your device and is not automatically synchronised with the shared web dashboard directory."
        },
        {
          "heading": "Selecting a motorcycle school",
          "image": "lesson-school",
          "imageAlt": "Selecting no school or a local motorcycle school in the lesson form",
          "paragraphs": [
            "In the Motorcycle School field, you can leave the lesson unassigned to a school or select an available local motorcycle school."
          ],
          "bullets": [
            "Local motorcycle schools are created in your personal workspace and are available when creating personal lessons.",
            "Connected motorcycle schools may appear in other parts of the app, but Android does not let you create new lessons for them."
          ],
          "note": "New lessons for a connected motorcycle school are created by an administrator through the web dashboard. Instructors can view assigned lessons and perform actions allowed by their role."
        },
        {
          "heading": "Setting the date, time and duration",
          "image": "lesson-time",
          "imageAlt": "Selecting the lesson date, start time and duration with available time suggestions",
          "paragraphs": [
            "Choose the start time using the hour and minute controls, then enter the lesson duration in minutes. The available minute increments may depend on instructor or motorcycle school settings."
          ],
          "note": "If the selected time overlaps with another lesson, the app displays a warning and suggests the nearest available start times when possible. You can select a suggestion or change the time manually."
        },
        {
          "heading": "Selecting a lesson type and course",
          "image": "lesson-type",
          "imageAlt": "Selecting a lesson type and the number of lessons already paid for in a course",
          "paragraphs": [
            "Choose the required lesson type from the list. If the option you need is not available, add it first in the directory settings."
          ],
          "note": "Lesson types managed by a connected motorcycle school can be changed by an administrator in the web version. When you select a new course, the app may ask how many lessons have already been paid for. Enter the actual number paid."
        },
        {
          "heading": "Price, payment and comment",
          "image": "lesson-finance",
          "imageAlt": "Lesson price, training area rental, received payment and comment fields",
          "paragraphs": [
            "Fill in the financial fields if needed and add a comment."
          ],
          "bullets": [
            "Lesson price.",
            "Training area rental cost.",
            "Whether payment has been received.",
            "The amount actually received.",
            "A comment with additional information."
          ],
          "note": "If payment has not been received, do not mark it as received. Financial analytics count the amount actually received as income."
        },
        {
          "heading": "Saving the lesson",
          "paragraphs": [
            "Before saving, check the student, motorcycle school, date, time, duration, lesson type and payment details."
          ],
          "steps": [
            "Tap Save Lesson.",
            "After it is saved, the new lesson appears in the calendar for the selected date."
          ]
        },
        {
          "heading": "Working with a connected motorcycle school",
          "paragraphs": [
            "If your account has an instructor role in a connected motorcycle school, new school lessons are created by an administrator through the web dashboard. Lessons assigned to you appear in your work calendar, and the available actions depend on your permissions."
          ]
        }
,        {
          "heading": "Creating a lesson in the web dashboard",
          "paragraphs": [
            "The MotoInstructor web dashboard lets you create lessons for motorcycle school students, assign an instructor and select a training programme. This workflow is used for lessons at a connected motorcycle school and is separate from creating personal lessons in the Android app."
          ]
        },
        {
          "heading": "Selecting an instructor",
          "paragraphs": [
            "In the **Participants and Programme** section, select the instructor who will conduct the lesson.",
            "If you are signed in as an instructor, the field may display your current instructor profile without allowing you to select another person. The available options depend on your access permissions."
          ]
        },
        {
          "heading": "Selecting a student",
          "paragraphs": [
            "Choose a student from the **Student** list.",
            "If the student is not yet registered:",
            "1. Click **+ Student**.\n2. Enter the student's first and last name.\n3. Add a phone number, Telegram contact and email address if needed.\n4. Click **Save Student**.",
            "The new student will be added to the list and automatically selected for the lesson."
          ]
        },
        {
          "heading": "Selecting a school or branch",
          "paragraphs": [
            "For owners and administrators, the school or branch is determined by the active calendar context.",
            "If an instructor is viewing all assigned schools, the form also displays a **Lesson School** field. Select the specific school or branch for the new lesson.",
            "The selected school determines which part of the organisation the lesson belongs to."
          ]
        },
        {
          "heading": "Selecting a training programme",
          "paragraphs": [
            "The **Training Programme** field offers two options:",
            "- **One-off lesson** - select a lesson type from the catalogue.\n- **Course** - select a course template with its defined number of lessons.",
            "For one-off lessons, the duration and price may be prefilled using the values configured in the catalogue.",
            "When you select a course, it is automatically assigned to the student and added to their profile along with the new lesson."
          ]
        },
        {
          "heading": "Setting the date, time and duration",
          "paragraphs": [
            "In the **Time and Duration** section, select the lesson date and start time.",
            "Time selection takes into account instructor availability, configured time intervals and existing lessons. Available hours and minutes are shown in the selection lists.",
            "Set the lesson duration in minutes. The minimum is 15 minutes, the maximum is 1,440 minutes, and the adjustment step is 15 minutes.",
            "The number of training units is displayed alongside the duration. One training unit equals 60 minutes.",
            "If no time is available on the selected date, the system will notify you. Past dates can be selected manually without automatic availability suggestions."
          ]
        },
        {
          "heading": "Price and notes",
          "paragraphs": [
            "For a one-off lesson, you can enter the price per 60 minutes. The system calculates the total price based on the lesson duration.",
            "For lessons included in a course, payment is covered by the selected training programme.",
            "Use the **Notes** field to add any additional information about the lesson."
          ]
        },
        {
          "heading": "Saving the lesson in the web dashboard",
          "paragraphs": [
            "Review the selected student, instructor, school, programme, date, time and duration.",
            "Click **Add Lesson**. Once saved successfully, the lesson will appear in the calendar.",
            "If the system displays schedule warnings, review them before treating the schedule as fully confirmed."
          ]
        },
      ],
      "related": [
        {
          "href": "/en/knowledge/driving-lesson-calendar",
          "label": "The MotoInstructor Lesson Calendar"
        },
        {
          "href": "/en/knowledge/android-student-directory",
          "label": "Personal student directory in Android"
        }
      ]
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
    { uk: "/knowledge/kalendar-zaniat", en: "/en/knowledge/driving-lesson-calendar" },
    { uk: "/knowledge/uchni-android", en: "/en/knowledge/android-student-directory" },
    { uk: "/knowledge/stvorennia-zaniattia", en: "/en/knowledge/create-driving-lesson" }
  ];
}
