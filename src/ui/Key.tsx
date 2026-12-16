import React from 'react';

/** A key of the keyboard */
export const Key: React.FC<{ children: React.ReactNode }> = ({ children }) => <kbd className="key">{children}</kbd>;
