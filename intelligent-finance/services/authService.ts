import { User, UserData, BackupPrefs } from '../types';
import { v4 as uuidv4 } from 'uuid';
import { generateInitialUserData } from '../constants';

const USERS_KEY = 'infin_users';
const SESSION_KEY = 'infin_session';
const USER_DATA_KEY_PREFIX = 'infin_userdata_';
const BACKUP_PREFS_KEY_PREFIX = 'infin_backup_prefs_';


const saveStoredUsers = (users: { [email: string]: User & { passwordHash: string } }) => {
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
};

// Mock password hashing
const hashPassword = (password: string) => `hashed_${password}`;

const getStoredUsers = (): { [email: string]: User & { passwordHash: string } } => {
    try {
        const usersJson = localStorage.getItem(USERS_KEY);
        const users = usersJson ? JSON.parse(usersJson) : {};

        // Seed admin user if not present
        const adminEmail = 'admin';
        if (!users[adminEmail]) {
            const adminPassword = 'admin123';
            const adminUserId = '00000000-0000-0000-0000-000000000000'; // a static id for the demo user
            const adminUser: User & { passwordHash: string } = {
                id: adminUserId,
                email: adminEmail,
                name: 'Admin User',
                passwordHash: hashPassword(adminPassword),
            };
            users[adminEmail] = adminUser;
            saveStoredUsers(users);
            
            // Seed data for the admin user if it doesn't exist
            const adminDataKey = `${USER_DATA_KEY_PREFIX}${adminUserId}`;
            if (!localStorage.getItem(adminDataKey)) {
                const initialData = generateInitialUserData();
                localStorage.setItem(adminDataKey, JSON.stringify(initialData));
                const backupPrefs = { frequency: 'monthly', lastBackup: null };
                localStorage.setItem(`${BACKUP_PREFS_KEY_PREFIX}${adminUserId}`, JSON.stringify(backupPrefs));
            }
        }
        
        return users;
    } catch (e) {
        console.error("Error reading users from localStorage, resetting.", e);
        const users: { [email: string]: User & { passwordHash: string } } = {};
        const adminEmail = 'admin';
        const adminPassword = 'admin123';
        const adminUserId = '00000000-0000-0000-0000-000000000000';
        const adminUser: User & { passwordHash: string } = {
            id: adminUserId,
            email: adminEmail,
            name: 'Admin User',
            passwordHash: hashPassword(adminPassword),
        };
        users[adminEmail] = adminUser;
        saveStoredUsers(users);

        const adminDataKey = `${USER_DATA_KEY_PREFIX}${adminUserId}`;
        localStorage.removeItem(adminDataKey); // Clear potentially corrupt data
        const initialData = generateInitialUserData();
        localStorage.setItem(adminDataKey, JSON.stringify(initialData));
        const backupPrefs = { frequency: 'monthly', lastBackup: null };
        localStorage.setItem(`${BACKUP_PREFS_KEY_PREFIX}${adminUserId}`, JSON.stringify(backupPrefs));

        return users;
    }
};

export const authService = {
    async signUp(email: string, password: string, name: string): Promise<User> {
        return new Promise((resolve, reject) => {
            setTimeout(() => {
                const users = getStoredUsers();
                if (users[email.toLowerCase()]) {
                    return reject(new Error('An account with this email already exists.'));
                }

                const newUser: User & { passwordHash: string } = {
                    id: uuidv4(),
                    email: email.toLowerCase(),
                    name,
                    passwordHash: hashPassword(password),
                };
                
                users[newUser.email] = newUser;
                saveStoredUsers(users);

                // Save initial data for the new user
                const initialData = generateInitialUserData();
                this.saveUserData(newUser.id, initialData);
                this.saveBackupPrefs(newUser.id, { frequency: 'monthly', lastBackup: null });

                // Create a session
                const { passwordHash, ...userToReturn } = newUser;
                localStorage.setItem(SESSION_KEY, JSON.stringify(userToReturn));

                resolve(userToReturn);
            }, 500);
        });
    },

    async login(email: string, password: string): Promise<User> {
         return new Promise((resolve, reject) => {
            setTimeout(() => {
                const users = getStoredUsers();
                const user = users[email.toLowerCase()];

                if (!user || user.passwordHash !== hashPassword(password)) {
                    return reject(new Error('Invalid email or password.'));
                }
                
                const { passwordHash, ...userToReturn } = user;
                localStorage.setItem(SESSION_KEY, JSON.stringify(userToReturn));
                resolve(userToReturn);
            }, 500);
        });
    },
    
    async updateUser(userId: string, updateData: Partial<User> & { currentPassword?: string; newPassword?: string }): Promise<User> {
        return new Promise((resolve, reject) => {
             setTimeout(() => {
                const users = getStoredUsers();
                const userEmail = Object.keys(users).find(email => users[email].id === userId);

                if (!userEmail) {
                    return reject(new Error("User not found."));
                }
                
                let user = users[userEmail];

                if (updateData.newPassword) {
                    if (!updateData.currentPassword || user.passwordHash !== hashPassword(updateData.currentPassword)) {
                        return reject(new Error("Incorrect current password."));
                    }
                    user.passwordHash = hashPassword(updateData.newPassword);
                }

                user = { ...user, name: updateData.name || user.name, email: updateData.email?.toLowerCase() || user.email };
                
                if (updateData.email && userEmail !== updateData.email.toLowerCase()) {
                    delete users[userEmail];
                }
                users[user.email] = user;

                saveStoredUsers(users);

                const { passwordHash, ...userToReturn } = user;
                // Update session if the current user is being updated
                const sessionUser = this.getSession();
                if (sessionUser?.id === userId) {
                     localStorage.setItem(SESSION_KEY, JSON.stringify(userToReturn));
                }
                
                resolve(userToReturn);
            }, 500);
        });
    },

    logout() {
        localStorage.removeItem(SESSION_KEY);
    },

    getSession(): User | null {
        try {
            const session = localStorage.getItem(SESSION_KEY);
            return session ? JSON.parse(session) : null;
        } catch (e) {
            return null;
        }
    },
    
    getInitialData(): UserData {
        return generateInitialUserData();
    },

    getUserData(userId: string): UserData {
        try {
            const data = localStorage.getItem(`${USER_DATA_KEY_PREFIX}${userId}`);
            if (data) {
                const parsedData = JSON.parse(data);
                // Backwards compatibility for users created before new features
                if (!parsedData.recurringTransactions) parsedData.recurringTransactions = {};
                if (!parsedData.dashboardConfig) parsedData.dashboardConfig = {};
                if (!parsedData.journalEntries) parsedData.journalEntries = {};
                if (!parsedData.auditLog) parsedData.auditLog = [];
                if (!parsedData.accessibilitySettings) {
                    parsedData.accessibilitySettings = { fontSize: 'medium', highContrast: false, reduceMotion: false };
                }
                if (parsedData.geminiApiKey === undefined) {
                    parsedData.geminiApiKey = '';
                }
                if (parsedData.openrouterApiKey === undefined) {
                    parsedData.openrouterApiKey = '';
                }
                if (parsedData.aiProvider === undefined) {
                    parsedData.aiProvider = 'gemini';
                }
                if (parsedData.aiModel === undefined) {
                    parsedData.aiModel = 'gemini-2.5-flash';
                }
                const initialData = generateInitialUserData();
                parsedData.businesses.forEach((b: any) => {
                    if (!parsedData.recurringTransactions[b.id]) parsedData.recurringTransactions[b.id] = [];
                    if (!parsedData.journalEntries[b.id]) parsedData.journalEntries[b.id] = [];
                    if (!parsedData.dashboardConfig[b.id]) {
                        const initialBusinessId = initialData.businesses[0].id;
                        parsedData.dashboardConfig[b.id] = initialData.dashboardConfig[initialBusinessId];
                    }
                });
                return parsedData;
            }
        } catch (e) {
            // fall through to return initial data
        }
        // If no data, generate and save initial data
        const initialData = generateInitialUserData();
        this.saveUserData(userId, initialData);
        return initialData;
    },

    saveUserData(userId: string, data: UserData) {
        localStorage.setItem(`${USER_DATA_KEY_PREFIX}${userId}`, JSON.stringify(data));
    },

    getBackupPrefs(userId: string): BackupPrefs | null {
        try {
            const prefs = localStorage.getItem(`${BACKUP_PREFS_KEY_PREFIX}${userId}`);
            return prefs ? JSON.parse(prefs) : { frequency: 'monthly', lastBackup: null };
        } catch {
            return { frequency: 'monthly', lastBackup: null };
        }
    },

    saveBackupPrefs(userId: string, prefs: BackupPrefs) {
        localStorage.setItem(`${BACKUP_PREFS_KEY_PREFIX}${userId}`, JSON.stringify(prefs));
    },

    getGeminiApiKey(userId: string): string | null {
        try {
            const data = localStorage.getItem(`${USER_DATA_KEY_PREFIX}${userId}`);
            if (data) {
                const parsedData = JSON.parse(data);
                return parsedData.geminiApiKey || null;
            }
        } catch (e) {
            return null;
        }
        return null;
    },

    getOpenRouterApiKey(userId: string): string | null {
        try {
            const data = localStorage.getItem(`${USER_DATA_KEY_PREFIX}${userId}`);
            if (data) {
                const parsedData = JSON.parse(data);
                return parsedData.openrouterApiKey || null;
            }
        } catch (e) {
            return null;
        }
        return null;
    },
};