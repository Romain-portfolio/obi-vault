import { useState } from 'react';

import clsx from 'clsx';

import AppConfirm from '../../../components/ui/AppConfirm/AppConfirm';
import AppModal from '../../../components/ui/AppModal/AppModal';
import AppTable, { type AppTableColumn } from '../../../components/ui/AppTable/AppTable';
import IconButton from '../../../components/ui/Buttons/IconButton/IconButton';
import { reportError } from '../../errors/errorStore';
import PasswordCell from '../PasswordCell/PasswordCell';
import PasswordForm from '../PasswordForm/PasswordForm';
import { getPassword } from '../api';
import { type LoginEntry, type LoginEntryWithPassword, type NewLoginEntry } from '../types';

import styles from './PasswordTable.module.css';

export type PasswordTableProps = {
    loginEntries: LoginEntry[];
    className?: string;
    onDelete: (passwordId: string) => void;
    onDuplicate: (passwordId: string) => void;
    onModify: (newLoginEntry: NewLoginEntry, loginEntryToModifyId: string) => Promise<void>;
};

export default function PasswordTable({
    loginEntries,
    className,
    onDelete,
    onDuplicate,
    onModify,
}: PasswordTableProps) {
    const [loginEntryToModify, setLoginEntryToModify] = useState<
        LoginEntryWithPassword | undefined
    >(undefined);
    const [loginEntryToDelete, setLoginEntryToDelete] = useState<LoginEntry | undefined>(undefined);
    const hasNotes = loginEntries.some((loginEntry) => loginEntry.note.trim() !== '');
    const confirmIsOpen = !!loginEntryToDelete;

    const getKey = (passwordEntry: LoginEntry) => {
        return passwordEntry.id;
    };

    const closeDeleteModal = () => {
        setLoginEntryToDelete(undefined);
    };

    const closeModifyModal = () => {
        setLoginEntryToModify(undefined);
    };

    const handleDeleteConfirm = () => {
        if (!loginEntryToDelete) return;
        onDelete(loginEntryToDelete.id);
        closeDeleteModal();
    };

    const handleModify = async (newLoginEntry: NewLoginEntry) => {
        if (loginEntryToModify) {
            await onModify(newLoginEntry, loginEntryToModify.id);
        }
        closeModifyModal();
    };

    const handleModifyClick = async (loginEntry: LoginEntry) => {
        try {
            const password = await getPassword(loginEntry.id);
            const loginEntryToModifyWithPassword = {
                ...loginEntry,
                password: password,
            };
            setLoginEntryToModify(loginEntryToModifyWithPassword);
        } catch (error) {
            reportError(error, 'Impossible de modifier le mot de passe. Réessayez.');
        }
    };

    const nameUserColumns: AppTableColumn<LoginEntry>[] = [
        {
            key: 'name',
            header: 'Nom',
            align: 'left',
            render: (loginEntry) => loginEntry.name,
        },
        {
            key: 'user',
            header: 'Identifiant',
            align: 'left',
            render: (loginEntry) => loginEntry.user,
        },
    ];

    const noteColumn: AppTableColumn<LoginEntry> = {
        key: 'notes',
        header: 'Notes',
        align: 'left',
        render: (loginEntry) => loginEntry.note,
    };

    const passwordColumn: AppTableColumn<LoginEntry> = {
        key: 'password',
        header: 'Mot de passe',
        align: 'left',
        width: '200px',
        render: (loginEntry) => <PasswordCell loginEntryId={loginEntry.id} />,
    };

    const actionsColumn: AppTableColumn<LoginEntry> = {
        key: 'actions',
        header: 'Actions',
        align: 'center',
        width: '140px',
        render: (loginEntry) => (
            <div className={styles.actionWrapper}>
                <IconButton
                    icon="pencil"
                    label="Modifier"
                    size="sm"
                    onClick={() => {
                        handleModifyClick(loginEntry);
                    }}
                />
                <IconButton
                    icon="duplicate"
                    label="Dupliquer"
                    size="sm"
                    onClick={() => {
                        onDuplicate(loginEntry.id);
                    }}
                />
                <IconButton
                    icon="trash"
                    label="Supprimer"
                    size="sm"
                    tone="danger"
                    onClick={() => {
                        setLoginEntryToDelete(loginEntry);
                    }}
                />
            </div>
        ),
    };

    const passwordTableColumns: AppTableColumn<LoginEntry>[] = [
        ...nameUserColumns,
        ...(hasNotes ? [noteColumn] : []),
        passwordColumn,
        actionsColumn,
    ];

    return (
        <div className={clsx(styles.tableWrapper, className)}>
            <AppTable
                columns={passwordTableColumns}
                items={loginEntries}
                getKey={getKey}
                emptyListMessage="Pas de mots de passe à afficher"
            />
            <AppModal isOpen={!!loginEntryToModify} onClose={closeModifyModal}>
                <h2>Modifier le mot de passe</h2>
                {loginEntryToModify && (
                    <PasswordForm
                        onSubmitEntry={handleModify}
                        initialValues={{
                            name: loginEntryToModify.name,
                            user: loginEntryToModify.user,
                            password: loginEntryToModify.password,
                            note: loginEntryToModify.note,
                        }}
                        buttonText="Modifier"
                    />
                )}
            </AppModal>
            <AppConfirm
                title="Supprimer le mot de passe"
                message={
                    loginEntryToDelete
                        ? `Supprimer « ${loginEntryToDelete.name} » ? Cette action est définitive.`
                        : ''
                }
                confirmLabel="Supprimer"
                confirmTone="danger"
                isOpen={confirmIsOpen}
                onConfirm={handleDeleteConfirm}
                onCancel={closeDeleteModal}
            />
        </div>
    );
}
